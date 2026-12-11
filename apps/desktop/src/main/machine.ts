import { randomUUID } from 'node:crypto'
import process from 'node:process'

import { ListenFailed } from '@tamery/cli/src/errors'
import { LocalAccount } from '@tamery/cli/src/local-account'
import type { Approver, MachineAgents } from '@tamery/cli/src/machine/handlers'
import { startMachine } from '@tamery/cli/src/machine/run'
import { runtime } from '@tamery/cli/src/runtime'
import type { VaultAccount } from '@tamery/cli/src/vault'
import { Vault } from '@tamery/cli/src/vault'
import type {
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import { AgentsOff } from '@tamery/shared/errors/machine'
import { toError } from '@tamery/shared/utils'
import { hasErrnoCode } from '@tamery/shared/utils/errno'
import { Cause, Deferred, Effect, Exit, Queue, Redacted, Stream } from 'effect'

export type MachineAccount =
  | { kind: 'keep' }
  | { kind: 'switch'; account: VaultAccount }

export type MachineProcessRequest =
  | {
      type: 'start'
      account: MachineAccount
      key: string
      name: string
      port: number
      publicUrl: string | null
    }
  | { type: 'answer'; id: string; agents: boolean; allowed: boolean }
  | { type: 'agents'; id: string; agentIds: readonly string[] | null }
  | { type: 'agent-item'; id: string; item: RemoteAgentItem }
  | { type: 'agent-end'; id: string; off: boolean }

export type MachineProcessReply =
  | { type: 'listening'; url: string }
  | { type: 'started'; registerError: string | null; url: string }
  | { type: 'registered'; registerError: string | null }
  | { type: 'failed'; message: string }
  | {
      type: 'approval'
      id: string
      label: string
      code: string
      linked: boolean
    }
  | { type: 'allow-agents'; id: string; from: string }
  | { type: 'settled'; id: string }
  | { type: 'list-agents'; id: string }
  | { type: 'run-agent'; id: string; from: string; prompt: RemoteAgentPrompt }
  | { type: 'stop-agent'; id: string }

const ANSWER_TIMEOUT_MS = 2 * 60 * 1000
const MAX_WAITING = 3

const reply = (message: MachineProcessReply) =>
  process.parentPort.postMessage(message)

interface Answer {
  agents: boolean
  allowed: boolean
}

const DECLINED: Answer = { agents: false, allowed: false }

const waiting = new Map<string, Deferred.Deferred<Answer>>()

const askMain = Effect.fn(function* askMain(
  question:
    | Omit<Extract<MachineProcessReply, { type: 'allow-agents' }>, 'id'>
    | Omit<Extract<MachineProcessReply, { type: 'approval' }>, 'id'>
) {
  const id = randomUUID()
  const answer = yield* Deferred.make<Answer>()
  waiting.set(id, answer)
  reply({ ...question, id })
  return yield* Deferred.await(answer).pipe(
    Effect.timeoutOrElse({
      duration: ANSWER_TIMEOUT_MS,
      orElse: () => Effect.succeed(DECLINED),
    }),
    Effect.ensuring(
      Effect.sync(() => {
        waiting.delete(id)
        reply({ id, type: 'settled' })
      })
    )
  )
})

const isFull = () => waiting.size >= MAX_WAITING

const approver: Approver = {
  ask: (request) => askMain({ ...request, type: 'approval' }),
  isFull,
}

const LIST_TIMEOUT = '5 seconds'

const listings = new Map<string, Deferred.Deferred<readonly string[] | null>>()
const turns = new Map<
  string,
  Queue.Queue<RemoteAgentItem, AgentsOff | Cause.Done>
>()

/** WARN(security): Agents run in main, which alone decides whether this computer serves them and answers their asks. */
const agents: MachineAgents = {
  allow: (from) =>
    isFull()
      ? Effect.succeed(false)
      : askMain({ from, type: 'allow-agents' }).pipe(
          Effect.map(({ allowed }) => allowed)
        ),
  list: Effect.gen(function* list() {
    const id = randomUUID()
    const listed = yield* Deferred.make<readonly string[] | null>()
    listings.set(id, listed)
    reply({ id, type: 'list-agents' })
    return yield* Deferred.await(listed).pipe(
      Effect.timeoutOrElse({
        duration: LIST_TIMEOUT,
        orElse: () => Effect.succeed(null),
      }),
      Effect.ensuring(Effect.sync(() => listings.delete(id)))
    )
  }),
  run: (prompt, from) =>
    Stream.unwrap(
      Effect.gen(function* run() {
        const id = randomUUID()
        const items = yield* Queue.unbounded<
          RemoteAgentItem,
          AgentsOff | Cause.Done
        >()
        turns.set(id, items)
        yield* Effect.addFinalizer(() =>
          Effect.sync(() => {
            if (turns.delete(id)) {
              reply({ id, type: 'stop-agent' })
            }
          })
        )
        reply({ from, id, prompt, type: 'run-agent' })
        return Stream.fromQueue(items)
      })
    ),
}

const failed = (message: string) => reply({ message, type: 'failed' })

const serve = Effect.fn(function* serve({
  account,
  key,
  name,
  port,
  publicUrl,
}: Extract<MachineProcessRequest, { type: 'start' }>) {
  const vault = yield* Vault
  yield* vault.useKey(key)
  if (account.kind === 'switch') {
    const localAccount = yield* LocalAccount
    yield* localAccount.set(account.account)
  }
  const signedIn = yield* vault.account
  if (!signedIn) {
    failed('Sign in again to let other devices use this computer.')
    return
  }
  const { registerError, url } = yield* startMachine({
    agents,
    approver,
    name,
    onListening: (listening) => reply({ type: 'listening', url: listening }),
    onRegistered: (error) =>
      reply({ registerError: error, type: 'registered' }),
    port,
    publicUrl: publicUrl === null ? null : new URL(publicUrl),
    userId: signedIn.id,
  })
  reply({ registerError, type: 'started', url })
  yield* Effect.never
})

const start = (request: Extract<MachineProcessRequest, { type: 'start' }>) =>
  serve(request).pipe(
    Effect.scoped,
    Effect.catchCause((cause) =>
      Effect.sync(() => {
        const failure = Cause.squash(cause)
        failed(
          failure instanceof ListenFailed &&
            hasErrnoCode(
              failure.cause && Redacted.value(failure.cause),
              'EADDRINUSE'
            )
            ? `Port ${request.port} is busy. Quit whatever else uses it, then restart Tamery.`
            : toError(failure).message
        )
      })
    )
  )

process.parentPort.on(
  'message',
  ({ data }: { data: MachineProcessRequest }) => {
    switch (data.type) {
      case 'start': {
        runtime.runFork(start(data))
        return
      }
      case 'answer': {
        const answer = waiting.get(data.id)
        if (answer) {
          Deferred.doneUnsafe(
            answer,
            Exit.succeed({ agents: data.agents, allowed: data.allowed })
          )
        }
        return
      }
      case 'agents': {
        const listed = listings.get(data.id)
        if (listed) {
          Deferred.doneUnsafe(listed, Exit.succeed(data.agentIds))
        }
        return
      }
      case 'agent-item': {
        const items = turns.get(data.id)
        if (items) {
          Queue.offerUnsafe(items, data.item)
        }
        return
      }
      default: {
        const items = turns.get(data.id)
        if (items) {
          turns.delete(data.id)
          if (data.off) {
            Queue.failCauseUnsafe(items, Cause.fail(new AgentsOff()))
          } else {
            Queue.endUnsafe(items)
          }
        }
      }
    }
  }
)
