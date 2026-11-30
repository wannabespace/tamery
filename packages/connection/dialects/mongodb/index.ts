import { Dialect } from '@tamery/shared/enums/connection-type'
import { Effect, Layer } from 'effect'

import { toDriverError } from '../../errors/to-driver-error'
import { RunningQueries } from '../../queries/cancellation'
import { driverCall } from '../../queries/driver'
import { Executor } from '../../queries/executor'
import { perConnection } from '../../queries/per-connection'
import { Transactions } from '../../queries/transactions'
import { makeClients } from './client'
import { runScript } from './run'

const make = Effect.gen(function* makeMongodb() {
  const queries = yield* RunningQueries
  const transactions = yield* Transactions
  const getClient = yield* makeClients
  const supportsTransactions = yield* perConnection((connectionString) =>
    getClient(connectionString).pipe(
      Effect.flatMap((client) =>
        driverCall(Dialect.MongoDB, () =>
          client.db('admin').command({ hello: 1 })
        )
      ),
      Effect.map((hello) => Boolean(hello.setName) || hello.msg === 'isdbgrid')
    )
  )

  return {
    ...transactions.queries(Dialect.MongoDB),

    beginTransaction: ({ accessMode, connectionString, ownerId }) =>
      transactions
        .register(
          Effect.gen(function* begin() {
            const client = yield* getClient(connectionString)
            const readOnly = accessMode === 'read only'
            const session = (yield* supportsTransactions(connectionString))
              ? yield* Effect.acquireRelease(
                  Effect.sync(() => client.startSession()),
                  (started) =>
                    Effect.orDie(
                      driverCall(Dialect.MongoDB, () => started.endSession())
                    )
                )
              : null
            session?.startTransaction()
            return {
              commit: Effect.asVoid(
                driverCall(Dialect.MongoDB, () =>
                  Promise.resolve(session?.commitTransaction())
                )
              ),
              execute: (text, _values, options) =>
                runScript(
                  queries,
                  client,
                  {
                    connectionString,
                    readOnly,
                    session: session ?? undefined,
                    text,
                  },
                  options
                ),
              rollback: Effect.asVoid(
                driverCall(Dialect.MongoDB, () =>
                  Promise.resolve(session?.abortTransaction())
                )
              ),
            }
          }),
          ownerId
        )
        .pipe(Effect.map((txId) => ({ txId }))),

    cancel: queries.cancel,

    execute: ({ connectionString, query: text, ...options }) =>
      Effect.scoped(
        getClient(connectionString).pipe(
          Effect.flatMap((client) =>
            runScript(
              queries,
              client,
              { connectionString, readOnly: false, text },
              options
            )
          )
        )
      ),

    openSession: () =>
      Effect.fail(
        toDriverError(
          Dialect.MongoDB,
          new Error('Transactions are not supported')
        )
      ),
  } satisfies typeof Executor.Service
})

export const layer = Layer.effect(Executor, make)
