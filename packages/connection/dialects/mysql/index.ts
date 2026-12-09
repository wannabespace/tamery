import { Dialect } from '@tamery/shared/enums/connection-type'
import { logDriverError } from '@tamery/shared/telemetry/sanitize-log'
import { Effect, Layer } from 'effect'
import type { PoolOptions } from 'mysql2'
import type * as mysql2Promise from 'mysql2/promise'

import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
import type { TxHandle } from '../../queries/transactions'
import { Transactions } from '../../queries/transactions'
import { makePools } from './client'
import { mysql2 } from './driver'
import { runOn } from './run'

const SERVER_STATUS_IN_TRANS = 1

const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.MySQL, call)

const pooled = (pool: mysql2Promise.Pool) =>
  Effect.acquireRelease(
    driver(() => pool.getConnection()),
    (connection) => Effect.sync(() => connection.release())
  )

const make = Effect.gen(function* makeMysql() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getPool = yield* makePools

  const handle = (
    connection: mysql2Promise.Connection,
    { conf, connectionString }: { conf: PoolOptions; connectionString: string }
  ): TxHandle => ({
    commit: driver(() => connection.commit()),
    execute: (sql, values, options) =>
      runOn(
        queries,
        connection,
        { conf, connectionString, sql, values },
        options
      ),
    rollback: driver(() => connection.rollback()),
    // WARN(engine): mysql2 exposes the OK packet's transaction flags only on a result header, hence the no-op `DO 0`.
    status: driver(() =>
      connection.query<mysql2Promise.ResultSetHeader>('DO 0')
    ).pipe(
      Effect.map(([header]) =>
        // oxlint-disable-next-line no-bitwise -- the server status is a bit field
        (header.serverStatus & SERVER_STATUS_IN_TRANS) === 0 ? 'ended' : 'open'
      )
    ),
  })

  return {
    ...transactions.queries(Dialect.MySQL),

    beginTransaction: ({
      accessMode,
      connectionString,
      isolationLevel,
      ownerId,
    }) =>
      transactions
        .register(
          Effect.gen(function* begin() {
            const { conf, pool } = yield* getPool(connectionString)
            const connection = yield* pooled(pool)
            // WARN(engine): MySQL's START TRANSACTION cannot carry an isolation level; SET TRANSACTION applies it to the next one.
            if (isolationLevel) {
              yield* driver(() =>
                connection.query(
                  `SET TRANSACTION ISOLATION LEVEL ${isolationLevel}`
                )
              )
            }
            yield* driver(() =>
              connection.query(
                accessMode
                  ? `START TRANSACTION ${accessMode}`
                  : 'START TRANSACTION'
              )
            )
            return handle(connection, { conf, connectionString })
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.scoped(
        Effect.gen(function* execute() {
          const { conf, pool } = yield* getPool(connectionString)
          const connection = yield* pooled(pool)
          return yield* runOn(
            queries,
            connection,
            { conf, connectionString, sql, values },
            options
          )
        })
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* openSession() {
            const { conf } = yield* getPool(connectionString)
            const connection = yield* Effect.acquireRelease(
              driver(() => mysql2.createConnection(conf)),
              (session) => Effect.orDie(driver(() => session.end()))
            )
            connection.on('error', logDriverError)
            return handle(connection, { conf, connectionString })
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
