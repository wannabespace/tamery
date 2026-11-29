import '@tamery/shared/arktype-config'
import process from 'node:process'

import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { forwarding } from '@tamery/connection/forwarding'
import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { Executor, toQueryOutcome } from '@tamery/connection/queries/executor'
import { queryRuntime } from '@tamery/connection/queries/executors'
import { Transactions } from '@tamery/connection/queries/transactions'
import type { ConfirmHostKey } from '@tamery/connection/ssh/host-key'
import { tunnelForwarding } from '@tamery/connection/ssh/tunnel'
import { isConnectionError } from '@tamery/shared/connections'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Deferred, Effect, Exit, FiberMap, Match, Queue, Stream } from 'effect'

import type { CopyDatabaseRequest } from './copy-database'
import { copyDatabase } from './copy-database'
import { causeMessage } from './errors'

export type QueryProcessRequest =
  | {
      type: 'call'
      id: number
      dialect: Dialect
      method: keyof QueryExecutor
      args: unknown
    }
  | { type: 'hostKey'; hostKeyId: number; trusted: boolean }
  | { type: 'resetTransactions' }
  | { type: 'copyDatabase'; id: number; request: CopyDatabaseRequest }
  | { type: 'cancelCopy'; copyId: string }

export type QueryProcessReply =
  | { type: 'result'; id: number; result: unknown }
  | { type: 'error'; id: number; error: string }
  | {
      type: 'hostKey'
      hostKeyId: number
      prompt: Parameters<ConfirmHostKey>[0]
    }
  | { type: 'copyLog'; id: number; line: string }

const reply = (message: QueryProcessReply) =>
  process.parentPort.postMessage(message)

const hostKeyAnswers = new Map<number, Deferred.Deferred<boolean>>()
let nextHostKeyId = 0

const askHostKey = Effect.fn(function* askHostKey(
  prompt: Parameters<ConfirmHostKey>[0]
) {
  const hostKeyId = nextHostKeyId
  nextHostKeyId += 1
  const answer = yield* Deferred.make<boolean>()
  hostKeyAnswers.set(hostKeyId, answer)
  reply({ hostKeyId, prompt, type: 'hostKey' })
  return yield* Deferred.await(answer).pipe(
    Effect.ensuring(Effect.sync(() => hostKeyAnswers.delete(hostKeyId)))
  )
})

forwarding.use((connectionString) =>
  tunnelForwarding(connectionString, (prompt) =>
    queryRuntime.runPromise(askHostKey(prompt))
  )
)

const execute = ({
  args,
  dialect,
  method,
}: Extract<QueryProcessRequest, { type: 'call' }>) =>
  toQueryOutcome(
    Effect.andThen(Executor, (executor) =>
      (
        executor[method] as (
          args: unknown
        ) => Effect.Effect<unknown, DriverError>
      )(args)
    ).pipe(Effect.provide(Executors.get(dialect)))
  )

// WARN: A cancelled copy still answers, or its caller never settles.
const respond =
  (id: number) =>
  <A, E, R>(effect: Effect.Effect<A, E, R>) =>
    effect.pipe(
      Effect.onExit((exit) =>
        Effect.sync(() =>
          reply(
            Exit.isSuccess(exit)
              ? { id, result: exit.value, type: 'result' }
              : { error: causeMessage(exit.cause), id, type: 'error' }
          )
        )
      )
    )

const requests = Stream.callback<QueryProcessRequest>((queue) => {
  const listener = ({ data }: { data: QueryProcessRequest }) => {
    Queue.offerUnsafe(queue, data)
  }
  return Effect.acquireRelease(
    Effect.sync(() => process.parentPort.on('message', listener)),
    () => Effect.sync(() => process.parentPort.off('message', listener))
  )
})

const serve = Effect.gen(function* serve() {
  const copies = yield* FiberMap.make<string>()
  const handle = Match.type<QueryProcessRequest>().pipe(
    Match.discriminators('type')({
      call: (call) => respond(call.id)(execute(call)),
      cancelCopy: ({ copyId }) => FiberMap.remove(copies, copyId),
      copyDatabase: ({ id, request: copy }) =>
        FiberMap.run(
          copies,
          copy.id,
          copyDatabase(copy, (line) =>
            reply({ id, line, type: 'copyLog' })
          ).pipe(Effect.as(null), respond(id))
        ),
      hostKey: ({ hostKeyId, trusted }) =>
        Effect.sync(() => {
          const answer = hostKeyAnswers.get(hostKeyId)
          if (answer) {
            Deferred.doneUnsafe(answer, Exit.succeed(trusted))
          }
        }),
      resetTransactions: () =>
        Effect.andThen(Transactions, (transactions) => transactions.reset),
    }),
    Match.exhaustive
  )
  yield* Stream.runForEach(requests, (request) =>
    Effect.forkScoped(handle(request), { startImmediately: true })
  )
})

queryRuntime.runFork(Effect.scoped(serve))

process.on('uncaughtException', (error) => {
  if (isConnectionError(error)) {
    logDriverError(error)
    return
  }
  throw error
})

process.on('unhandledRejection', (reason) => {
  if (isConnectionError(reason)) {
    logDriverError(reason)
    return
  }
  throw reason
})
