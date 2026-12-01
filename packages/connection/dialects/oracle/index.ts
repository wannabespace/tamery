import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, Layer } from 'effect'
import type * as OracleDb from 'oracledb'

import type { DriverError } from '../../errors/errors'
import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
import type { TxHandle } from '../../queries/transactions'
import { Transactions } from '../../queries/transactions'
import { connect, makePools } from './client'
import { runOn } from './run'

const driver = <A>(call: () => PromiseLike<A>) =>
  driverCall(Dialect.Oracle, call)

const closing = (acquire: Effect.Effect<OracleDb.Connection, DriverError>) =>
  Effect.acquireRelease(acquire, (connection) =>
    Effect.orDie(driver(() => connection.close()))
  )

const make = Effect.gen(function* makeOracle() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getPool = yield* makePools

  const handle = (
    connection: OracleDb.Connection,
    connectionString: string
  ): TxHandle => ({
    commit: driver(() => connection.commit()),
    execute: (sql, values, options) =>
      runOn(
        queries,
        connection,
        { autoCommit: false, connectionString, sql, values },
        options
      ),
    rollback: driver(() => connection.rollback()),
    status: Effect.sync(() =>
      connection.transactionInProgress ? 'open' : 'ended'
    ),
  })

  return {
    ...transactions.queries(Dialect.Oracle),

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
            const connection = yield* closing(
              driver(() => pool.getConnection())
            )
            // WARN(engine): READ ONLY and ISOLATION LEVEL are alternative clauses of one SET TRANSACTION.
            const setting =
              accessMode === 'read only'
                ? 'READ ONLY'
                : isolationLevel && `ISOLATION LEVEL ${isolationLevel}`
            if (setting) {
              yield* driver(() =>
                connection.execute(`SET TRANSACTION ${setting}`)
              )
            }
            return handle(connection, connectionString)
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.scoped(
        Effect.gen(function* execute() {
          const pool = yield* getPool(connectionString)
          const connection = yield* closing(driver(() => pool.getConnection()))
          return yield* runOn(
            queries,
            connection,
            { autoCommit: true, connectionString, sql, values },
            options
          )
        })
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          closing(connect(connectionString)).pipe(
            Effect.map((connection) => handle(connection, connectionString))
          ),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
