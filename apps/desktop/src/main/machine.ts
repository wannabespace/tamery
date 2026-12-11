import { randomUUID } from 'node:crypto'
import process from 'node:process'

import { ListenFailed } from '@tamery/cli/src/errors'
import { LocalAccount } from '@tamery/cli/src/local-account'
import type { Approver } from '@tamery/cli/src/machine/handlers'
import { startMachine } from '@tamery/cli/src/machine/run'
import { runtime } from '@tamery/cli/src/runtime'
import type { VaultAccount } from '@tamery/cli/src/vault'
import { Vault } from '@tamery/cli/src/vault'
import { toError } from '@tamery/shared/utils'
import { hasErrnoCode } from '@tamery/shared/utils/errno'
import { Cause, Deferred, Effect, Exit, Redacted } from 'effect'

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
  | { type: 'answer'; id: string; allowed: boolean }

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
      teammate: string | null
    }
  | { type: 'settled'; id: string }

const ANSWER_TIMEOUT_MS = 2 * 60 * 1000
const MAX_WAITING = 3

const reply = (message: MachineProcessReply) =>
  process.parentPort.postMessage(message)

const waiting = new Map<string, Deferred.Deferred<boolean>>()

const approver: Approver = {
  ask: Effect.fn(function* ask(request) {
    const id = randomUUID()
    const answer = yield* Deferred.make<boolean>()
    waiting.set(id, answer)
    reply({ ...request, id, type: 'approval' })
    return yield* Deferred.await(answer).pipe(
      Effect.timeoutOrElse({
        duration: ANSWER_TIMEOUT_MS,
        orElse: () => Effect.succeed(false),
      }),
      Effect.ensuring(
        Effect.sync(() => {
          waiting.delete(id)
          reply({ id, type: 'settled' })
        })
      )
    )
  }),
  isFull: () => waiting.size >= MAX_WAITING,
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
    if (data.type === 'start') {
      runtime.runFork(start(data))
    } else {
      const answer = waiting.get(data.id)
      if (answer) {
        Deferred.doneUnsafe(answer, Exit.succeed(data.allowed))
      }
    }
  }
)
