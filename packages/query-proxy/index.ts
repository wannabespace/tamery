import { createHash } from 'node:crypto'

import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import { DriverErrorSchema } from '@tamery/connection/errors/errors'
import { Executor, toQueryFailure } from '@tamery/connection/queries/executor'
import type { QueryServices } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import { Effect, Schema } from 'effect'

import { DriverFailed } from './errors'
import type { ConnectionInput, QueryPayloads } from './rpcs'

export type { ConnectionInput } from './rpcs'
export { DriverFailed } from './errors'
export { makeQueryRpcs } from './rpcs'

export interface QueryResolvers<E, R> {
  connection: (
    input: ConnectionInput,
    dialect: Dialect
  ) => Effect.Effect<{ connectionString: string; ownerId: string }, E, R>
  owner: Effect.Effect<string, E, R>
}

type Payload<Method extends keyof typeof QueryPayloads> =
  (typeof QueryPayloads)[Method]['Type']

const getScopedQueryId = (ownerId: string, queryId: string) =>
  createHash('sha256')
    .update(JSON.stringify([ownerId, queryId]))
    .digest('hex')

const MAX_ROWS = 100_000

const decodeDriverError = Schema.decodeSync(DriverErrorSchema)

// WARN(security): The client reads the `DriverError` in `failure`, so its message is redacted and its cause never leaves.
export const toDriverFailed = (failure: DriverError) => {
  const encoded = toQueryFailure(failure)
  const message = redactSecrets(encoded.message)
  return new DriverFailed({
    failure: decodeDriverError({ ...encoded, message }),
    message,
  })
}

const dialectHandlers = <E, R>(
  dialect: Dialect,
  resolve: QueryResolvers<E, R>
) => {
  const answer = <A>(
    run: (executor: typeof Executor.Service) => Effect.Effect<A, DriverError>
  ) =>
    Effect.andThen(Executor, run).pipe(
      Effect.provide(Executors.get(dialect)),
      Effect.mapError(toDriverFailed)
    )
  return {
    beginTransaction: Effect.fn(function* beginTransaction(
      input: Payload<'beginTransaction'>
    ) {
      const connection = yield* resolve.connection(input, dialect)
      return yield* answer((executor) =>
        executor.beginTransaction({ ...input, ...connection })
      )
    }),
    cancel: Effect.fn(function* cancel(input: Payload<'cancel'>) {
      const { connectionString, ownerId } = yield* resolve.connection(
        input,
        dialect
      )
      return yield* answer((executor) =>
        executor.cancel({
          connectionString,
          queryId: getScopedQueryId(ownerId, input.queryId),
        })
      )
    }),
    commitTransaction: Effect.fn(function* commitTransaction(
      input: Payload<'commitTransaction'>
    ) {
      const ownerId = yield* resolve.owner
      return yield* answer((executor) =>
        executor.commitTransaction({ ...input, ownerId })
      )
    }),
    execute: Effect.fn(function* execute(input: Payload<'execute'>) {
      const { connectionString, ownerId } = yield* resolve.connection(
        input,
        dialect
      )
      return yield* answer((executor) =>
        executor.execute({
          ...input,
          connectionString,
          maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
          queryId: input.queryId
            ? getScopedQueryId(ownerId, input.queryId)
            : undefined,
        })
      )
    }),
    executeTransaction: Effect.fn(function* executeTransaction(
      input: Payload<'executeTransaction'>
    ) {
      const ownerId = yield* resolve.owner
      return yield* answer((executor) =>
        executor.executeTransaction({
          ...input,
          maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
          ownerId,
          queryId: input.queryId
            ? getScopedQueryId(ownerId, input.queryId)
            : undefined,
        })
      )
    }),
    openSession: Effect.fn(function* openSession(
      input: Payload<'openSession'>
    ) {
      const connection = yield* resolve.connection(input, dialect)
      return yield* answer((executor) => executor.openSession(connection))
    }),
    rollbackTransaction: Effect.fn(function* rollbackTransaction(
      input: Payload<'rollbackTransaction'>
    ) {
      const ownerId = yield* resolve.owner
      return yield* answer((executor) =>
        executor.rollbackTransaction({ ...input, ownerId })
      )
    }),
    transactionStatus: Effect.fn(function* transactionStatus(
      input: Payload<'transactionStatus'>
    ) {
      const ownerId = yield* resolve.owner
      return yield* answer((executor) =>
        executor.transactionStatus({ ...input, ownerId })
      )
    }),
  } satisfies Record<keyof typeof Executor.Service, unknown>
}

type DialectHandlers<E, R> = ReturnType<typeof dialectHandlers<E, R>>

export type QueryHandlers<E, R> = {
  readonly [
    Tag in `query.${Dialect}.${keyof DialectHandlers<E, R>}`
  ]: Tag extends `query.${string}.${infer Method extends keyof DialectHandlers<E, R>}`
    ? DialectHandlers<E, R>[Method]
    : never
}

export const queryHandlers = <E, R>(resolve: QueryResolvers<E, R>) =>
  // WARN(cast): `Object.fromEntries` loses the tags; `toLayer` still checks every handler against the contract.
  Object.fromEntries(
    Object.values(Dialect).flatMap((dialect) =>
      Object.entries(dialectHandlers(dialect, resolve)).map(
        ([method, handler]) => [`query.${dialect}.${method}`, handler]
      )
    )
  ) as QueryHandlers<E, R | QueryServices>
