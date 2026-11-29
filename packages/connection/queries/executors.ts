import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, Layer, ManagedRuntime } from 'effect'

import type { Executor, QueryExecutor } from '.'
import { handleQueryError } from '.'
import { Executors } from '../dialects'
import type { DriverError } from '../errors/errors'
import { RunningQueries } from './cancellation'
import { driverCause } from './driver'
import { Transactions } from './transactions'

export const queryLayer = Executors.layer.pipe(
  Layer.provideMerge(Layer.mergeAll(RunningQueries.layer, Transactions.layer))
)

// WARN: One per process: a cancel and a transaction call find their query and transaction only in the runtime that started them.
export const queryRuntime = ManagedRuntime.make(queryLayer)

const run = <A>(
  effect: Effect.Effect<A, DriverError, Executors | Transactions>
) =>
  handleQueryError(() =>
    queryRuntime.runPromise(effect.pipe(Effect.mapError(driverCause)))
  )()

const promised = (dialect: Dialect): QueryExecutor => {
  const call = <A>(
    method: (executor: Executor) => Effect.Effect<A, DriverError>
  ) =>
    run(
      Effect.andThen(Executors, (all) => all.of(dialect)).pipe(
        Effect.flatMap(method)
      )
    )
  return {
    beginTransaction: (args) =>
      call((executor) => executor.beginTransaction(args)),
    cancel: (args) => call((executor) => executor.cancel(args)),
    commitTransaction: (args) =>
      call((executor) => executor.commitTransaction(args)),
    execute: (args) => call((executor) => executor.execute(args)),
    executeTransaction: (args) =>
      call((executor) => executor.executeTransaction(args)),
    openSession: (args) => call((executor) => executor.openSession(args)),
    rollbackTransaction: (args) =>
      call((executor) => executor.rollbackTransaction(args)),
    transactionStatus: (args) =>
      call((executor) => executor.transactionStatus(args)),
  }
}

export const executors: Record<Dialect, QueryExecutor> = {
  clickhouse: promised(Dialect.ClickHouse),
  duckdb: promised(Dialect.DuckDB),
  mongodb: promised(Dialect.MongoDB),
  mssql: promised(Dialect.MSSQL),
  mysql: promised(Dialect.MySQL),
  oracle: promised(Dialect.Oracle),
  postgres: promised(Dialect.Postgres),
  sqlite: promised(Dialect.SQLite),
}

export const resetTransactions = () =>
  run(Effect.andThen(Transactions, (transactions) => transactions.reset))

export const getPostgresPool = (connectionString: string) =>
  queryRuntime.runPromise(
    Effect.andThen(Executors, (all) => all.postgres).pipe(
      Effect.flatMap((postgres) => postgres.getPool(connectionString)),
      Effect.mapError(driverCause)
    )
  )
