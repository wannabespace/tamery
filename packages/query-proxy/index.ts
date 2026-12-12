import { createHash } from 'node:crypto'

import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { toDriverError } from '@tamery/connection/errors/to-driver-error'
import { Executor, toQueryFailure } from '@tamery/connection/queries/executor'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/telemetry/sanitize-log'
import { Clock, Effect, Schema } from 'effect'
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

type WriteGuard<E> = (query: string) => Effect.Effect<void, E>

export interface QueryResolvers<E, R> {
  /** WARN(security): With `guardWrite` every statement passes it in a read-only transaction never committed; `recheck` re-asks it before each later step. */
  connection: (
    input: ConnectionInput,
    dialect: Dialect
  ) => Effect.Effect<
    {
      connectionString: string
      guardWrite: WriteGuard<E> | null
      ownerId: string
      recheck: Effect.Effect<WriteGuard<E> | null, E, R> | null
    },
    E,
    R
  >
  /** WARN(security): A `rechecked` caller reaches only a transaction opened here, so a pruned or forged id never skips the recheck. */
  owner: Effect.Effect<{ id: string; rechecked: boolean }, E, R>
}

const getScopedQueryId = (ownerId: string, queryId: string) =>
  createHash('sha256')
    .update(JSON.stringify([ownerId, queryId]))
    .digest('hex')

const MAX_ROWS = 100_000
const GRANT_IDLE_MS = 30 * 60 * 1000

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

const gone = (dialect: Dialect) =>
  Effect.fail(
    toDriverFailed(
      toDriverError(dialect, new Error('The transaction is no longer open.'))
    )
  )

export const queryHandlers = <E, R>(resolve: QueryResolvers<E, R>) => {
  const grants = new Map<
    string,
    {
      guardWrite: WriteGuard<E> | null
      recheck: Effect.Effect<WriteGuard<E> | null, E, R> | null
      usedAt: number
    }
  >()

  const forget = (ownerId: string, txId: string) =>
    Effect.sync(() => grants.delete(getScopedQueryId(ownerId, txId)))

  const rollback = (dialect: Dialect, ownerId: string, txId: string) =>
    answer(dialect, (executor) =>
      executor.rollbackTransaction({ ownerId, txId })
    ).pipe(Effect.ensuring(forget(ownerId, txId)))

  const begin = Effect.fn(function* begin(
    dialect: Dialect,
    input: ConnectionInput,
    open: (
      executor: typeof Executor.Service,
      connection: { connectionString: string; ownerId: string }
    ) => Effect.Effect<{ txId: string }, DriverError>
  ) {
    const { connectionString, guardWrite, ownerId, recheck } =
      yield* resolve.connection(input, dialect)
    const begun = yield* answer(dialect, (executor) =>
      guardWrite
        ? executor.beginTransaction({
            accessMode: 'read only',
            connectionString,
            ownerId,
          })
        : open(executor, { connectionString, ownerId })
    )
    if (guardWrite || recheck) {
      const now = yield* Clock.currentTimeMillis
      for (const [key, grant] of grants) {
        if (now - grant.usedAt > GRANT_IDLE_MS) {
          grants.delete(key)
        }
      }
      grants.set(getScopedQueryId(ownerId, begun.txId), {
        guardWrite,
        recheck,
        usedAt: now,
      })
    }
    return begun
  })

  // WARN(security): Before every step after the first, so revoking access or a role change stops a transaction already open; a refusal rolls it back.
  const authorize = Effect.fn(function* authorize(
    dialect: Dialect,
    txId: string
  ) {
    const owner = yield* resolve.owner
    const grant = grants.get(getScopedQueryId(owner.id, txId))
    if (!grant) {
      if (owner.rechecked) {
        yield* Effect.ignore(rollback(dialect, owner.id, txId))
        return yield* gone(dialect)
      }
      return { began: null, current: null, ownerId: owner.id }
    }
    const current = grant.recheck
      ? yield* grant.recheck.pipe(
          Effect.tapError(() =>
            Effect.ignore(rollback(dialect, owner.id, txId))
          )
        )
      : null
    // WARN(security): A transaction begun with write access stays writable, so losing it ends the transaction: a read there could still write through a function or sequence.
    if (current && !grant.guardWrite) {
      yield* Effect.ignore(rollback(dialect, owner.id, txId))
      yield* current('COMMIT')
      return yield* gone(dialect)
    }
    grant.usedAt = yield* Clock.currentTimeMillis
    return { began: grant.guardWrite, current, ownerId: owner.id }
  })

  return {
    BeginTransaction: (input: Rpc.Payload<typeof BeginTransaction>) =>
      begin(input.dialect, input, (executor, connection) =>
        executor.beginTransaction({ ...input, ...connection })
      ),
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
      const { began, current, ownerId } = yield* authorize(dialect, txId)
      const guardWrite = began ?? current
      if (guardWrite) {
        yield* rollback(dialect, ownerId, txId)
        if (!began) {
          yield* guardWrite('COMMIT')
        }
        return
      }
      return yield* answer(dialect, (executor) =>
        executor.commitTransaction({ ownerId, txId })
      ).pipe(Effect.ensuring(forget(ownerId, txId)))
    }),
    ExecuteQuery: Effect.fn(function* execute(
      input: Rpc.Payload<typeof ExecuteQuery>
    ) {
      const { connectionString, guardWrite, ownerId } =
        yield* resolve.connection(input, input.dialect)
      if (guardWrite) {
        yield* guardWrite(input.query)
        return yield* Effect.acquireUseRelease(
          answer(input.dialect, (executor) =>
            executor.beginTransaction({
              accessMode: 'read only',
              connectionString,
              ownerId,
            })
          ),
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
            ).pipe(Effect.ignore)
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
      const { began, current, ownerId } = yield* authorize(dialect, input.txId)
      const guardWrite = began ?? current
      if (guardWrite) {
        yield* guardWrite(input.query)
      }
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
      const { ownerId } = yield* authorize(dialect, txId)
      return yield* answer(dialect, (executor) =>
        executor.transactionStatus({ ownerId, txId })
      )
    }),
    OpenSession: (input: Rpc.Payload<typeof OpenSession>) =>
      begin(input.dialect, input, (executor, connection) =>
        executor.openSession(connection)
      ),
    RollbackTransaction: Effect.fn(function* rollbackTransaction({
      dialect,
      txId,
    }: Rpc.Payload<typeof RollbackTransaction>) {
      const owner = yield* resolve.owner
      return yield* rollback(dialect, owner.id, txId)
    }),
  }
}
