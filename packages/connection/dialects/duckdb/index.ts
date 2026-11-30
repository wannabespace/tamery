import { Dialect, Provider } from '@tamery/shared/enums/connection-type'
import { Effect, Layer } from 'effect'

import { getProviderOfScheme } from '../../connection-parts'
import type { DriverError } from '../../errors/errors'
import { toDriverError } from '../../errors/to-driver-error'
import { readConnectionString } from '../../parse-connection-string'
import { RunningQueries } from '../../queries/cancellation'
import { Executor } from '../../queries/executor'
import { Transactions } from '../../queries/transactions'
import { fileTransport } from './file'
import { makeMotherduckTransport } from './motherduck'
import type { DuckdbTransport } from './run'

const make = Effect.gen(function* makeDuckdb() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const file = fileTransport(queries)
  const motherduck = yield* makeMotherduckTransport(queries)

  const getTransport = (
    connectionString: string
  ): Effect.Effect<DuckdbTransport, DriverError> => {
    const { host, scheme } = readConnectionString(connectionString)
    if (!host) {
      return Effect.succeed(file)
    }
    if (getProviderOfScheme(scheme) !== Provider.MotherDuck) {
      return Effect.fail(
        toDriverError(
          Dialect.DuckDB,
          new Error(
            `Tamery cannot tell which service runs this DuckDB server: its string starts with ${scheme}://, not motherduck://.`
          )
        )
      )
    }
    return Effect.succeed(motherduck)
  }

  return {
    ...transactions.queries(Dialect.DuckDB),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          getTransport(connectionString).pipe(
            Effect.flatMap((transport) =>
              transport.transaction(
                connectionString,
                accessMode === 'read only'
              )
            )
          ),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      getTransport(connectionString).pipe(
        Effect.flatMap((transport) =>
          transport.run({ connectionString, sql, values, ...options })
        )
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          getTransport(connectionString).pipe(
            Effect.flatMap((transport) =>
              transport.openSession(connectionString)
            )
          ),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
