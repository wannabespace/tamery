import '@orpc/effect/extensions/effect'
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

// WARN: The code and message stay what clients read before the failure was typed; a client decodes the `DriverError` from `data`, which the server's error interceptor never redacts.
export const toQueryError = (failure: DriverError) => {
  const encoded = toQueryFailure(failure)
  const data = { ...encoded, message: redactSecrets(encoded.message) }
  return new ORPCError('INTERNAL_SERVER_ERROR', {
    cause: Redacted.value(failure.cause),
    data,
    message: data.message,
  })
}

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
  // WARN: `.effect` cannot read the services of a generic builder's context (`InferEffectServices` stays deferred), so each yielded effect takes them from the request here; handlerGen still provides the same context at run time with the request's signal and `effect/wrap`.
  const withServices =
    (context: MergedContext<TInitial, TInjected>) =>
    <A, E>(effect: Effect.Effect<A, E, QueryServices | R>) =>
      effect.pipe(Effect.provideContext(context['effect/context']))
  const answer = <A>(effect: Effect.Effect<A, DriverError, Executor>) =>
    effect.pipe(
      Effect.provide(Executors.get(name)),
      Effect.mapError(toQueryError)
    )
  type Methods = typeof Executor.Service
  return {
    beginTransaction: orpc
      .input(type<Params<Methods['beginTransaction']>>())
      .effect(function* beginTransaction({ context, errors, input }) {
        const connection = yield* resolve
          .connection(input, context, name, errors)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.beginTransaction({ ...input, ...connection })
          )
        ).pipe(withServices(context))
      }),
    cancel: orpc
      .input(type<Params<Methods['cancel']>>())
      .effect(function* cancel({ context, errors, input }) {
        const { connectionString, ownerId } = yield* resolve
          .connection(input, context, name, errors)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.cancel({
              ...input,
              connectionString,
              queryId: getScopedQueryId(ownerId, input.queryId),
            })
          )
        ).pipe(withServices(context))
      }),
    commitTransaction: orpc
      .input(type<Params<Methods['commitTransaction']>>())
      .effect(function* commitTransaction({ context, input }) {
        const ownerId = yield* resolve
          .owner(context)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.commitTransaction({ ...input, ownerId })
          )
        ).pipe(withServices(context))
      }),
    execute: orpc
      .input(type<Params<Methods['execute']>>())
      .effect(function* execute({ context, errors, input }) {
        const { connectionString, ownerId } = yield* resolve
          .connection(input, context, name, errors)
          .pipe(withServices(context))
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
        ).pipe(withServices(context))
      }),
    executeTransaction: orpc
      .input(type<Params<Methods['executeTransaction']>>())
      .effect(function* executeTransaction({ context, input }) {
        const ownerId = yield* resolve
          .owner(context)
          .pipe(withServices(context))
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
        ).pipe(withServices(context))
      }),
    openSession: orpc
      .input(type<Params<Methods['openSession']>>())
      .effect(function* openSession({ context, errors, input }) {
        const connection = yield* resolve
          .connection(input, context, name, errors)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.openSession({ ...input, ...connection })
          )
        ).pipe(withServices(context))
      }),
    rollbackTransaction: orpc
      .input(type<Params<Methods['rollbackTransaction']>>())
      .effect(function* rollbackTransaction({ context, input }) {
        const ownerId = yield* resolve
          .owner(context)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.rollbackTransaction({ ...input, ownerId })
          )
        ).pipe(withServices(context))
      }),
    transactionStatus: orpc
      .input(type<Params<Methods['transactionStatus']>>())
      .effect(function* transactionStatus({ context, input }) {
        const ownerId = yield* resolve
          .owner(context)
          .pipe(withServices(context))
        return yield* answer(
          Effect.andThen(Executor, (executor) =>
            executor.transactionStatus({ ...input, ownerId })
          )
        ).pipe(withServices(context))
      }),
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
