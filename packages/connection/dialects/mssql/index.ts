import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
import { Effect, Layer } from 'effect'

import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
import { Transactions } from '../../queries/transactions'
import { makePools, mssql, poolConfig } from './client'
import { runRequest } from './run'

const XACT_UNCOMMITTABLE = -1

const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.MSSQL, call)

const make = Effect.gen(function* makeMssql() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getPool = yield* makePools

  return {
    ...transactions.queries(Dialect.MSSQL),

    beginTransaction: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* begin() {
            const pool = yield* getPool(connectionString)
            const transaction = pool.transaction()
            // WARN(engine): SQL Server rolls back a transaction a statement aborts, and mssql's rollback() then rejects with EABORT, replacing the statement's error.
            let aborted = false
            transaction.on('rollback', (byServer: boolean) => {
              aborted = byServer
            })
            yield* driver(() => transaction.begin())
            return {
              commit: driver(() => transaction.commit()),
              execute: (sql, values, options) =>
                runRequest(
                  queries,
                  transaction.request(),
                  { connectionString, sql, values },
                  options
                ),
              rollback: Effect.suspend(() =>
                aborted ? Effect.void : driver(() => transaction.rollback())
              ),
            }
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.scoped(
        getPool(connectionString).pipe(
          Effect.flatMap((pool) =>
            runRequest(
              queries,
              pool.request(),
              { connectionString, sql, values },
              options
            )
          )
        )
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* openSession() {
            const config = yield* poolConfig(connectionString)
            const session = yield* Effect.acquireRelease(
              driver(() =>
                new mssql.ConnectionPool({
                  ...config,
                  // WARN(engine): `min: 1` keeps the idle reaper off the one connection, which would roll the transaction back.
                  pool: { max: 1, min: 1 },
                }).connect()
              ),
              (pool) => Effect.orDie(driver(() => pool.close()))
            )
            session.on('error', logDriverError)
            return {
              commit: Effect.asVoid(
                driver(() => session.request().batch('COMMIT'))
              ),
              execute: (sql, values, options) =>
                runRequest(
                  queries,
                  session.request(),
                  // WARN(engine): Not `query`: sp_executesql rejects a batch leaving a transaction open (error 266) and drops its #temp tables.
                  { batch: true, connectionString, sql, values },
                  options
                ),
              rollback: Effect.asVoid(
                driver(() => session.request().batch('ROLLBACK'))
              ),
              status: driver(() =>
                session
                  .request()
                  .query<{ count: number; state: number }>(
                    'SELECT @@TRANCOUNT AS count, XACT_STATE() AS state'
                  )
              ).pipe(
                Effect.map(({ recordset: [row] }) => {
                  if (!row?.count) {
                    return 'ended'
                  }
                  return row.state === XACT_UNCOMMITTABLE ? 'failed' : 'open'
                })
              ),
            }
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
