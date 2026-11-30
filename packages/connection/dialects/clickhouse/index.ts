import { Dialect } from '@tamery/shared/enums/connection-type'
import { toError, tryParseJson } from '@tamery/shared/utils'
import { Effect, Layer, Redacted } from 'effect'

import { toDriverError } from '../../errors/to-driver-error'
import { RunningQueries } from '../../queries/cancellation'
import { Executor } from '../../queries/executor'
import { Transactions } from '../../queries/transactions'
import { makeClients } from './client'
import { runQuery } from './run'

const make = Effect.gen(function* makeClickhouse() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getClient = yield* makeClients

  const execute = (args: Parameters<typeof runQuery>[2]) =>
    Effect.scoped(
      getClient(args.connectionString).pipe(
        Effect.flatMap((client) => runQuery(queries, client, args))
      )
    ).pipe(
      Effect.mapError((failure) => {
        const cause = Redacted.value(failure.cause)
        const message = tryParseJson<{ message?: string }>(
          toError(cause).message
        )?.message
        return message
          ? toDriverError(Dialect.ClickHouse, new Error(message, { cause }))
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

    openSession: () =>
      Effect.fail(
        toDriverError(
          Dialect.ClickHouse,
          new Error('Transactions are not supported')
        )
      ),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
