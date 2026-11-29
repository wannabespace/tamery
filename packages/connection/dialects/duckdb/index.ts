import { Dialect, Provider } from '@tamery/shared/enums/connection-type'
import { Effect, Layer } from 'effect'

import { getProviderOfScheme } from '../../connection-parts'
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

  const getTransport = (connectionString: string): DuckdbTransport => {
    const { host, scheme } = readConnectionString(connectionString)
    if (!host) {
      return file
    }
    if (getProviderOfScheme(scheme) !== Provider.MotherDuck) {
      throw new Error(
        `Tamery cannot tell which service runs this DuckDB server: its string starts with ${scheme}://, not motherduck://.`
      )
    }
    return motherduck
  }

  return {
    ...transactions.queries(Dialect.DuckDB),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          Effect.suspend(() =>
            getTransport(connectionString).transaction(
              connectionString,
              accessMode === 'read only'
            )
          ),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: sql, values = [], ...options }) =>
      Effect.suspend(() =>
        getTransport(connectionString).run({
          connectionString,
          sql,
          values,
          ...options,
        })
      ),

    openSession: ({ connectionString, ownerId }) =>
      transactions
        .register(
          Effect.suspend(() =>
            getTransport(connectionString).openSession(connectionString)
          ),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
