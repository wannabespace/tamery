import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/sanitize-log'
import { Effect } from 'effect'
import type { ClientBase, Pool } from 'pg'

import type { Executor } from '../../queries'
import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import type { TxHandle } from '../../queries/transactions'
import { Transactions } from '../../queries/transactions'
import { makePools, TimedClient } from './client'
import { runOn, TRANSACTION_STATUS } from './run'

const driver = <A>(call: () => A | PromiseLike<A>) =>
  driverCall(Dialect.Postgres, call)

const pooled = (pool: Pool) =>
  Effect.acquireRelease(
    driver(() => pool.connect()),
    (client) => Effect.sync(() => client.release())
  )

export const make = Effect.gen(function* makePostgres() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getPool = yield* makePools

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

  const executor = {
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
  } satisfies Executor

  return { ...executor, getPool }
})
