import { toError, uppercaseFirst } from '@tamery/shared/utils'
import { Context, Effect, Redacted, Schema } from 'effect'

import type {
  QueryExecuteResult,
  RunOptions,
  TransactionSettings,
  TransactionStatus,
} from '.'
import { replaceErrorPrefix } from '.'
import type { DriverError } from '../errors/errors'
import { DriverErrorSchema } from '../errors/errors'

export class Executor extends Context.Service<
  Executor,
  {
    execute: (
      args: {
        connectionString: string
        query: string
        values?: unknown[]
      } & RunOptions
    ) => Effect.Effect<QueryExecuteResult, DriverError>
    beginTransaction: (
      args: {
        connectionString: string
        ownerId?: string
      } & TransactionSettings
    ) => Effect.Effect<{ txId: string }, DriverError>
    openSession: (args: {
      connectionString: string
      ownerId?: string
    }) => Effect.Effect<{ txId: string }, DriverError>
    executeTransaction: (
      args: {
        txId: string
        query: string
        values: unknown[]
        ownerId?: string
      } & RunOptions
    ) => Effect.Effect<QueryExecuteResult, DriverError>
    transactionStatus: (args: {
      txId: string
      ownerId?: string
    }) => Effect.Effect<TransactionStatus, DriverError>
    commitTransaction: (args: {
      txId: string
      ownerId?: string
    }) => Effect.Effect<void, DriverError>
    rollbackTransaction: (args: {
      txId: string
      ownerId?: string
    }) => Effect.Effect<void, DriverError>
    cancel: (args: {
      connectionString: string
      queryId: string
    }) => Effect.Effect<void, DriverError>
  }
>()('connection/Executor') {}

export type QueryFailure = typeof DriverErrorSchema.Encoded

// WARN: `message` is the text a promise caller of `runQuery` read (an aggregate's first error, prefix stripped): `DriverError.message` alone is empty for an aggregate.
export const toQueryFailure = (failure: DriverError): QueryFailure => {
  const cause = Redacted.value(failure.cause)
  const [first = cause] = cause instanceof AggregateError ? cause.errors : []
  return {
    ...Schema.encodeSync(DriverErrorSchema)(failure),
    message: uppercaseFirst(replaceErrorPrefix(toError(first).message)),
  }
}

export type QueryOutcome<A> = { failure: QueryFailure } | { success: A }

export const toQueryOutcome = <A, R>(
  effect: Effect.Effect<A, DriverError, R>
): Effect.Effect<QueryOutcome<A>, never, R> =>
  effect.pipe(
    Effect.match({
      onFailure: (failure) => ({ failure: toQueryFailure(failure) }),
      onSuccess: (success) => ({ success }),
    })
  )

export type QueryExecutor = {
  [Method in keyof typeof Executor.Service]: (
    args: Parameters<(typeof Executor.Service)[Method]>[0]
  ) => Promise<
    QueryOutcome<Effect.Success<ReturnType<(typeof Executor.Service)[Method]>>>
  >
}
