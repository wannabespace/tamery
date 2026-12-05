import { createHash } from 'node:crypto'

import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { Executor, toQueryFailure } from '@tamery/connection/queries/executor'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { Effect, Schema } from 'effect'
import type { Rpc } from 'effect/rpc'

import { DriverFailed } from './errors'
import type {
  BeginTransaction,
  CancelQuery,
  CommitTransaction,
  ConnectionInput,
  ExecuteQuery,
  ExecuteTransactionQuery,
  GetTransactionStatus,
  OpenSession,
  RollbackTransaction,
} from './rpcs'

export type { ConnectionInput } from './rpcs'
export { DriverFailed } from './errors'
export { makeQueryRpcs } from './rpcs'

export interface QueryResolvers<E, R> {
  connection: (
    input: ConnectionInput,
    dialect: Dialect
  ) => Effect.Effect<{ connectionString: string; ownerId: string }, E, R>
  owner: Effect.Effect<string, E, R>
}

const getScopedQueryId = (ownerId: string, queryId: string) =>
  createHash('sha256')
    .update(JSON.stringify([ownerId, queryId]))
    .digest('hex')

const MAX_ROWS = 100_000

const decodeDriverError = Schema.decodeSync(DriverErrorSchema)

// WARN(security): The client reads the `DriverError` in `failure`, so its message is redacted and its cause never leaves.
export const toDriverFailed = (failure: DriverError) => {
  const encoded = toQueryFailure(failure)
  const message = redactSecrets(encoded.message)
  return new DriverFailed({
    failure: decodeDriverError({ ...encoded, message }),
    message,
  })
}

const answer = <A>(
  dialect: Dialect,
  run: (executor: typeof Executor.Service) => Effect.Effect<A, DriverError>
) =>
  Effect.andThen(Executor, run).pipe(
    Effect.provide(Executors.get(dialect)),
    Effect.mapError(toDriverFailed)
  )

export const queryHandlers = <E, R>(resolve: QueryResolvers<E, R>) => ({
  BeginTransaction: Effect.fn(function* beginTransaction(
    input: Rpc.Payload<typeof BeginTransaction>
  ) {
    const connection = yield* resolve.connection(input, input.dialect)
    return yield* answer(input.dialect, (executor) =>
      executor.beginTransaction({ ...input, ...connection })
    )
  }),
  CancelQuery: Effect.fn(function* cancel(
    input: Rpc.Payload<typeof CancelQuery>
  ) {
    const { connectionString, ownerId } = yield* resolve.connection(
      input,
      input.dialect
    )
    return yield* answer(input.dialect, (executor) =>
      executor.cancel({
        connectionString,
        queryId: getScopedQueryId(ownerId, input.queryId),
      })
    )
  }),
  CommitTransaction: Effect.fn(function* commitTransaction({
    dialect,
    txId,
  }: Rpc.Payload<typeof CommitTransaction>) {
    const ownerId = yield* resolve.owner
    return yield* answer(dialect, (executor) =>
      executor.commitTransaction({ ownerId, txId })
    )
  }),
  ExecuteQuery: Effect.fn(function* execute(
    input: Rpc.Payload<typeof ExecuteQuery>
  ) {
    const { connectionString, ownerId } = yield* resolve.connection(
      input,
      input.dialect
    )
    return yield* answer(input.dialect, (executor) =>
      executor.execute({
        ...input,
        connectionString,
        maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
        queryId: input.queryId
          ? getScopedQueryId(ownerId, input.queryId)
          : undefined,
      })
    )
  }),
  ExecuteTransactionQuery: Effect.fn(function* executeTransaction({
    dialect,
    ...input
  }: Rpc.Payload<typeof ExecuteTransactionQuery>) {
    const ownerId = yield* resolve.owner
    return yield* answer(dialect, (executor) =>
      executor.executeTransaction({
        ...input,
        maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
        ownerId,
        queryId: input.queryId
          ? getScopedQueryId(ownerId, input.queryId)
          : undefined,
      })
    )
  }),
  GetTransactionStatus: Effect.fn(function* transactionStatus({
    dialect,
    txId,
  }: Rpc.Payload<typeof GetTransactionStatus>) {
    const ownerId = yield* resolve.owner
    return yield* answer(dialect, (executor) =>
      executor.transactionStatus({ ownerId, txId })
    )
  }),
  OpenSession: Effect.fn(function* openSession(
    input: Rpc.Payload<typeof OpenSession>
  ) {
    const connection = yield* resolve.connection(input, input.dialect)
    return yield* answer(input.dialect, (executor) =>
      executor.openSession(connection)
    )
  }),
  RollbackTransaction: Effect.fn(function* rollbackTransaction({
    dialect,
    txId,
  }: Rpc.Payload<typeof RollbackTransaction>) {
    const ownerId = yield* resolve.owner
    return yield* answer(dialect, (executor) =>
      executor.rollbackTransaction({ ownerId, txId })
    )
  }),
})
