import { createHash } from 'node:crypto'

import type {
  BuilderWithMiddlewares,
  Context,
  ErrorMap,
  MergedContext,
  ORPCErrorConstructorMap,
  RouterClient,
} from '@orpc/server'
import { ORPCError, type } from '@orpc/server'
import { Executors } from '@tamery/connection/dialects'
import type { DriverError } from '@tamery/connection/errors/errors'
import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { Executor, toQueryFailure } from '@tamery/connection/queries/executor'
import { queryRuntime } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import type { AnyFunction, MaybePromise, Prettify } from '@tamery/shared/utils'
import { Effect, Redacted } from 'effect'

type Params<
  T extends AnyFunction,
  P extends Parameters<T>[0] = Parameters<T>[0],
> = Prettify<
  P extends { connectionString: string }
    ? Omit<P, 'connectionString'> & ConnectionInput
    : P
>

export type ConnectionInput =
  | { connectionString: string }
  | { connectionId: string; resourceName?: string | null }
  | { resourceId: string }

interface Resolvers<TContext, TErrors extends ErrorMap> {
  connection: (
    input: ConnectionInput,
    context: TContext,
    dialect: Dialect,
    errors: ORPCErrorConstructorMap<TErrors>
  ) => MaybePromise<{ connectionString: string; ownerId: string }>
  owner: (context: TContext) => MaybePromise<string>
}

const getScopedQueryId = (ownerId: string, queryId: string) =>
  createHash('sha256')
    .update(JSON.stringify([ownerId, queryId]))
    .digest('hex')

const MAX_ROWS = 100_000

const createQueryDialect = <
  TInitial extends Context,
  TInjected extends Context,
  TErrors extends ErrorMap,
>(
  name: Dialect,
  orpc: BuilderWithMiddlewares<TInitial, TInjected, TErrors>,
  resolve: Resolvers<MergedContext<TInitial, TInjected>, TErrors>
) => {
  const answer = <A>(effect: Effect.Effect<A, DriverError, Executor>) =>
    queryRuntime.runPromise(
      effect.pipe(
        Effect.provide(Executors.get(name)),
        // WARN: The code and message stay what clients read before the failure was typed; a client decodes the `DriverError` from `data`, which the server's error interceptor never redacts.
        Effect.mapError((failure) => {
          const encoded = toQueryFailure(failure)
          const data = { ...encoded, message: redactSecrets(encoded.message) }
          return new ORPCError('INTERNAL_SERVER_ERROR', {
            cause: Redacted.value(failure.cause),
            data,
            message: data.message,
          })
        })
      )
    )
  type Methods = typeof Executor.Service
  return {
    beginTransaction: orpc
      .input(type<Params<Methods['beginTransaction']>>())
      .handler(async ({ context, errors, input }) => {
        const connection = await resolve.connection(
          input,
          context,
          name,
          errors
        )
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.beginTransaction({ ...input, ...connection })
          )
        )
      }),
    cancel: orpc
      .input(type<Params<Methods['cancel']>>())
      .handler(async ({ context, errors, input }) => {
        const { connectionString, ownerId } = await resolve.connection(
          input,
          context,
          name,
          errors
        )
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.cancel({
              ...input,
              connectionString,
              queryId: getScopedQueryId(ownerId, input.queryId),
            })
          )
        )
      }),
    commitTransaction: orpc
      .input(type<Params<Methods['commitTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.commitTransaction({ ...input, ownerId })
          )
        )
      }),
    execute: orpc
      .input(type<Params<Methods['execute']>>())
      .handler(async ({ context, errors, input }) => {
        const { connectionString, ownerId } = await resolve.connection(
          input,
          context,
          name,
          errors
        )
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.execute({
              ...input,
              connectionString,
              maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
              queryId: input.queryId
                ? getScopedQueryId(ownerId, input.queryId)
                : undefined,
            })
          )
        )
      }),
    executeTransaction: orpc
      .input(type<Params<Methods['executeTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.executeTransaction({
              ...input,
              maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
              ownerId,
              queryId: input.queryId
                ? getScopedQueryId(ownerId, input.queryId)
                : undefined,
            })
          )
        )
      }),
    openSession: orpc
      .input(type<Params<Methods['openSession']>>())
      .handler(async ({ context, errors, input }) => {
        const connection = await resolve.connection(
          input,
          context,
          name,
          errors
        )
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.openSession({ ...input, ...connection })
          )
        )
      }),
    rollbackTransaction: orpc
      .input(type<Params<Methods['rollbackTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.rollbackTransaction({ ...input, ownerId })
          )
        )
      }),
    transactionStatus: orpc
      .input(type<Params<Methods['transactionStatus']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return answer(
          Effect.andThen(Executor, (executor) =>
            executor.transactionStatus({ ...input, ownerId })
          )
        )
      }),
  } satisfies Record<keyof QueryExecutor, unknown>
}

export const createQueryRouter = <
  TInitial extends Context,
  TInjected extends Context,
  TErrors extends ErrorMap,
>(
  orpc: BuilderWithMiddlewares<TInitial, TInjected, TErrors>,
  resolve: Resolvers<MergedContext<TInitial, TInjected>, TErrors>
) =>
  ({
    clickhouse: createQueryDialect(Dialect.ClickHouse, orpc, resolve),
    duckdb: createQueryDialect(Dialect.DuckDB, orpc, resolve),
    mongodb: createQueryDialect(Dialect.MongoDB, orpc, resolve),
    mssql: createQueryDialect(Dialect.MSSQL, orpc, resolve),
    mysql: createQueryDialect(Dialect.MySQL, orpc, resolve),
    oracle: createQueryDialect(Dialect.Oracle, orpc, resolve),
    postgres: createQueryDialect(Dialect.Postgres, orpc, resolve),
    sqlite: createQueryDialect(Dialect.SQLite, orpc, resolve),
  }) satisfies Record<Dialect, Record<keyof QueryExecutor, unknown>>

export type ORPCRouter = RouterClient<ReturnType<typeof createQueryRouter>>
