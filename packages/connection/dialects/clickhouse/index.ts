import { Dialect } from '@tamery/shared/enums/connection-type'
import { unsupported } from '@tamery/shared/unsupported'
import { toError, tryParseJson } from '@tamery/shared/utils'
import { Effect } from 'effect'

import type { Executor } from '../../queries'
import { RunningQueries } from '../../queries/cancellation'
import { driverCause, driverFailure } from '../../queries/driver'
import { Transactions } from '../../queries/transactions'
import { makeClients } from './client'
import { runQuery } from './run'

export const make = Effect.gen(function* makeClickhouse() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getClient = yield* makeClients

  const execute = (args: Parameters<typeof runQuery>[2]) =>
    getClient(args.connectionString).pipe(
      Effect.flatMap((client) => runQuery(queries, client, args)),
      Effect.mapError((failure) => {
        const cause = driverCause(failure)
        const message = tryParseJson<{ message?: string }>(
          toError(cause).message
        )?.message
        return message
          ? driverFailure(Dialect.ClickHouse, new Error(message, { cause }))
          : failure
      })
    )

  return {
    ...transactions.queries(Dialect.ClickHouse),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          Effect.succeed({
            commit: Effect.void,
            execute: (sql, _values, options) =>
              execute({
                connectionString,
                query: sql,
                readOnly: accessMode === 'read only',
                ...options,
              }),
            rollback: Effect.void,
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute,

    openSession: () => Effect.sync(unsupported('Transactions')),
  } satisfies Executor
})
