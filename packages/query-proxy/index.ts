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
  /** WARN(security): A `guardWrite` makes the connection read-only: every statement passes it and runs in a read-only transaction that never commits. */
  connection: (
    input: ConnectionInput,
    dialect: Dialect
  ) => Effect.Effect<
    {
      connectionString: string
      guardWrite: ((query: string) => Effect.Effect<void, E>) | null
      ownerId: string
    },
    E,
    R
  >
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

export const queryHandlers = <E, R>(resolve: QueryResolvers<E, R>) => {
  const readOnlyTransactions = new Map<
    string,
    (query: string) => Effect.Effect<void, E>
  >()
  const beginReadOnly = (
    dialect: Dialect,
    {
      connectionString,
      guardWrite,
      ownerId,
    }: Effect.Success<ReturnType<QueryResolvers<E, R>['connection']>>
  ) =>
    answer(dialect, (executor) =>
      executor.beginTransaction({
        accessMode: 'read only',
        connectionString,
        ownerId,
      })
    ).pipe(
      Effect.tap(({ txId }) =>
        Effect.sync(
          () => guardWrite && readOnlyTransactions.set(txId, guardWrite)
        )
      )
    )
  const end = (txId: string) =>
    Effect.sync(() => readOnlyTransactions.delete(txId))

  return {
    BeginTransaction: Effect.fn(function* beginTransaction(
      input: Rpc.Payload<typeof BeginTransaction>
    ) {
      const connection = yield* resolve.connection(input, input.dialect)
      if (connection.guardWrite) {
        return yield* beginReadOnly(input.dialect, connection)
      }
      return yield* answer(input.dialect, (executor) =>
        executor.beginTransaction({
          ...input,
          connectionString: connection.connectionString,
          ownerId: connection.ownerId,
        })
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
      ).pipe(Effect.ensuring(end(txId)))
    }),
    ExecuteQuery: Effect.fn(function* execute(
      input: Rpc.Payload<typeof ExecuteQuery>
    ) {
      const { connectionString, guardWrite, ownerId } =
        yield* resolve.connection(input, input.dialect)
      if (guardWrite) {
        yield* guardWrite(input.query)
        return yield* Effect.acquireUseRelease(
          beginReadOnly(input.dialect, {
            connectionString,
            guardWrite,
            ownerId,
          }),
          ({ txId }) =>
            answer(input.dialect, (executor) =>
              executor.executeTransaction({
                maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
                ownerId,
                query: input.query,
                queryId: input.queryId
                  ? getScopedQueryId(ownerId, input.queryId)
                  : undefined,
                txId,
                values: input.values ?? [],
              })
            ),
          ({ txId }) =>
            answer(input.dialect, (executor) =>
              executor.rollbackTransaction({ ownerId, txId })
            ).pipe(Effect.ignore, Effect.ensuring(end(txId)))
        )
      }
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
      yield* readOnlyTransactions.get(input.txId)?.(input.query) ?? Effect.void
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
      if (connection.guardWrite) {
        return yield* beginReadOnly(input.dialect, connection)
      }
      return yield* answer(input.dialect, (executor) =>
        executor.openSession({
          connectionString: connection.connectionString,
          ownerId: connection.ownerId,
        })
      )
    }),
    RollbackTransaction: Effect.fn(function* rollbackTransaction({
      dialect,
      txId,
    }: Rpc.Payload<typeof RollbackTransaction>) {
      const ownerId = yield* resolve.owner
      return yield* answer(dialect, (executor) =>
        executor.rollbackTransaction({ ownerId, txId })
      ).pipe(Effect.ensuring(end(txId)))
    }),
  }
}
