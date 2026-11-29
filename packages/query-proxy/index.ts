import { createHash } from 'node:crypto'

import type {
  BuilderWithMiddlewares,
  Context,
  ErrorMap,
  MergedContext,
  ORPCErrorConstructorMap,
  RouterClient,
} from '@orpc/server'
import { type } from '@orpc/server'
import { Executors } from '@tamery/connection/dialects'
import type { QueryExecutor } from '@tamery/connection/queries/executor'
import { Executor } from '@tamery/connection/queries/executor'
import { queryRuntime, runQuery } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import type { AnyFunction, MaybePromise, Prettify } from '@tamery/shared/utils'
import { Effect } from 'effect'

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
  const run = Effect.provide(Executors.get(name))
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
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.beginTransaction({ ...input, ...connection })
          ).pipe(run)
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
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.cancel({
              ...input,
              connectionString,
              queryId: getScopedQueryId(ownerId, input.queryId),
            })
          ).pipe(run)
        )
      }),
    commitTransaction: orpc
      .input(type<Params<Methods['commitTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.commitTransaction({ ...input, ownerId })
          ).pipe(run)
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
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.execute({
              ...input,
              connectionString,
              maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
              queryId: input.queryId
                ? getScopedQueryId(ownerId, input.queryId)
                : undefined,
            })
          ).pipe(run)
        )
      }),
    executeTransaction: orpc
      .input(type<Params<Methods['executeTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.executeTransaction({
              ...input,
              maxRows: Math.min(input.maxRows ?? MAX_ROWS, MAX_ROWS),
              ownerId,
              queryId: input.queryId
                ? getScopedQueryId(ownerId, input.queryId)
                : undefined,
            })
          ).pipe(run)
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
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.openSession({ ...input, ...connection })
          ).pipe(run)
        )
      }),
    rollbackTransaction: orpc
      .input(type<Params<Methods['rollbackTransaction']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.rollbackTransaction({ ...input, ownerId })
          ).pipe(run)
        )
      }),
    transactionStatus: orpc
      .input(type<Params<Methods['transactionStatus']>>())
      .handler(async ({ input, context }) => {
        const ownerId = await resolve.owner(context)
        return runQuery(
          queryRuntime,
          Effect.andThen(Executor, (executor) =>
            executor.transactionStatus({ ...input, ownerId })
          ).pipe(run)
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
