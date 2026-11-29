import { createHash } from 'node:crypto'

import type { WithEffectContext } from '@orpc/effect'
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
import type { QueryServices } from '@tamery/connection/queries/executors'
import { Dialect } from '@tamery/shared/enums/connection-type'
import { redactSecrets } from '@tamery/shared/sanitize-log'
import type { AnyFunction, Prettify } from '@tamery/shared/utils'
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

interface Resolvers<TContext, TErrors extends ErrorMap, R> {
  connection: (
    input: ConnectionInput,
    context: TContext,
    dialect: Dialect,
    errors: ORPCErrorConstructorMap<TErrors>
  ) => Effect.Effect<{ connectionString: string; ownerId: string }, unknown, R>
  owner: (context: TContext) => Effect.Effect<string, unknown, R>
}

const getScopedQueryId = (ownerId: string, queryId: string) =>
  createHash('sha256')
    .update(JSON.stringify([ownerId, queryId]))
    .digest('hex')

const MAX_ROWS = 100_000

const createQueryDialect = <
  TInitial extends Context & WithEffectContext<QueryServices | R>,
  TInjected extends Context,
  TErrors extends ErrorMap,
  R = never,
>(
  name: Dialect,
  orpc: BuilderWithMiddlewares<TInitial, TInjected, TErrors>,
  resolve: Resolvers<MergedContext<TInitial, TInjected>, TErrors, R>
) => {
  const run = <A>(
    context: MergedContext<TInitial, TInjected>,
    effect: Effect.Effect<A, unknown, QueryServices | R>
  ) => Effect.runPromiseWith(context['effect/context'])(effect)
  const answer = <A>(effect: Effect.Effect<A, DriverError, Executor>) =>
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
  type Methods = typeof Executor.Service
  return {
    beginTransaction: orpc
      .input(type<Params<Methods['beginTransaction']>>())
      .handler(({ context, errors, input }) =>
        run(
          context,
          Effect.gen(function* beginTransaction() {
            const connection = yield* resolve.connection(
              input,
              context,
              name,
              errors
            )
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.beginTransaction({ ...input, ...connection })
              )
            )
          })
        )
      ),
    cancel: orpc
      .input(type<Params<Methods['cancel']>>())
      .handler(({ context, errors, input }) =>
        run(
          context,
          Effect.gen(function* cancel() {
            const { connectionString, ownerId } = yield* resolve.connection(
              input,
              context,
              name,
              errors
            )
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.cancel({
                  ...input,
                  connectionString,
                  queryId: getScopedQueryId(ownerId, input.queryId),
                })
              )
            )
          })
        )
      ),
    commitTransaction: orpc
      .input(type<Params<Methods['commitTransaction']>>())
      .handler(({ input, context }) =>
        run(
          context,
          Effect.gen(function* commitTransaction() {
            const ownerId = yield* resolve.owner(context)
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.commitTransaction({ ...input, ownerId })
              )
            )
          })
        )
      ),
    execute: orpc
      .input(type<Params<Methods['execute']>>())
      .handler(({ context, errors, input }) =>
        run(
          context,
          Effect.gen(function* execute() {
            const { connectionString, ownerId } = yield* resolve.connection(
              input,
              context,
              name,
              errors
            )
            return yield* answer(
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
          })
        )
      ),
    executeTransaction: orpc
      .input(type<Params<Methods['executeTransaction']>>())
      .handler(({ input, context }) =>
        run(
          context,
          Effect.gen(function* executeTransaction() {
            const ownerId = yield* resolve.owner(context)
            return yield* answer(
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
          })
        )
      ),
    openSession: orpc
      .input(type<Params<Methods['openSession']>>())
      .handler(({ context, errors, input }) =>
        run(
          context,
          Effect.gen(function* openSession() {
            const connection = yield* resolve.connection(
              input,
              context,
              name,
              errors
            )
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.openSession({ ...input, ...connection })
              )
            )
          })
        )
      ),
    rollbackTransaction: orpc
      .input(type<Params<Methods['rollbackTransaction']>>())
      .handler(({ input, context }) =>
        run(
          context,
          Effect.gen(function* rollbackTransaction() {
            const ownerId = yield* resolve.owner(context)
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.rollbackTransaction({ ...input, ownerId })
              )
            )
          })
        )
      ),
    transactionStatus: orpc
      .input(type<Params<Methods['transactionStatus']>>())
      .handler(({ input, context }) =>
        run(
          context,
          Effect.gen(function* transactionStatus() {
            const ownerId = yield* resolve.owner(context)
            return yield* answer(
              Effect.andThen(Executor, (executor) =>
                executor.transactionStatus({ ...input, ownerId })
              )
            )
          })
        )
      ),
  } satisfies Record<keyof QueryExecutor, unknown>
}

export const createQueryRouter = <
  TInitial extends Context & WithEffectContext<QueryServices | R>,
  TInjected extends Context,
  TErrors extends ErrorMap,
  R = never,
>(
  orpc: BuilderWithMiddlewares<TInitial, TInjected, TErrors>,
  resolve: Resolvers<MergedContext<TInitial, TInjected>, TErrors, R>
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
