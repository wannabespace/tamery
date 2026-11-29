import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Effect, Layer } from 'effect'
import type { ClientBase, Pool } from 'pg'

import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
import type { TxHandle } from '../../queries/transactions'
import { Transactions } from '../../queries/transactions'
import { poolsLayer, TimedClient } from './client'
import { PostgresPools } from './pools'
import { runOn, TRANSACTION_STATUS } from './run'

const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.Postgres, call)

const pooled = (pool: Pool) =>
  Effect.acquireRelease(
    driver(() => pool.connect()),
    (client) => Effect.sync(() => client.release())
  )

const make = Effect.gen(function* makePostgres() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const { get: getPool } = yield* PostgresPools

  const handle = (
    client: ClientBase,
    { connectionString, pool }: { connectionString: string; pool: Pool }
  ): TxHandle => ({
    commit: Effect.asVoid(driver(() => client.query('COMMIT'))),
    execute: (sql, values, options) =>
      runOn(queries, client, { connectionString, pool, sql, values }, options),
    rollback: Effect.asVoid(driver(() => client.query('ROLLBACK'))),
    status: Effect.sync(
      () => TRANSACTION_STATUS[client.getTransactionStatus() ?? 'I']
    ),
  })

  return {
    ...transactions.queries(Dialect.Postgres),

    beginTransaction: ({
      accessMode,
      connectionString,
      isolationLevel,
      ownerId,
    }) =>
      transactions
        .register(
          Effect.gen(function* begin() {
            const pool = yield* getPool(connectionString)
            const client = yield* pooled(pool)
            yield* driver(() =>
              client.query(
                [
                  'BEGIN',
                  isolationLevel && `ISOLATION LEVEL ${isolationLevel}`,
                  accessMode,
                ]
                  .filter(Boolean)
                  .join(' ')
              )
            )
            return handle(client, { connectionString, pool })
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.scoped(
        Effect.gen(function* execute() {
          const pool = yield* getPool(connectionString)
          const client = yield* pooled(pool)
          return yield* runOn(
            queries,
            client,
            { connectionString, pool, sql, values },
            options
          )
        })
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* openSession() {
            const pool = yield* getPool(connectionString)
            const client = yield* Effect.acquireRelease(
              Effect.suspend(() => {
                const session = new TimedClient(pool.options)
                return Effect.as(
                  driver(() => session.connect()),
                  session
                )
              }),
              (session) => Effect.orDie(driver(() => session.end()))
            )
            client.on('error', logDriverError)
            return handle(client, { connectionString, pool })
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

// WARN: Copy database reads the pools through `Dialect.Postgres` alone: no other dialect's layer provides them.
export const layer = Layer.effect(Executor, make).pipe(
  Layer.provideMerge(poolsLayer)
)
