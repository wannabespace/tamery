import type { Dialect } from '@tamery/shared/enums/connection-type'
import { Context, Effect, Layer, Scope } from 'effect'

import type { Executor } from '../queries'
import type { RunningQueries } from '../queries/cancellation'
import type { Transactions } from '../queries/transactions'

const make = Effect.gen(function* makeExecutors() {
  const scope = yield* Effect.scope
  const context = yield* Effect.context<RunningQueries | Transactions>()

  // WARN: Each dialect loads its driver on first use, so a process never pays for the engines it does not talk to.
  const lazily = <A extends Executor>(
    load: () => Promise<{
      make: Effect.Effect<A, never, RunningQueries | Scope.Scope | Transactions>
    }>
  ) =>
    Effect.cached(
      Effect.promise(load).pipe(
        Effect.flatMap((dialect) => dialect.make),
        Scope.provide(scope),
        Effect.provideContext(context)
      )
    )

  const executors = {
    clickhouse: yield* lazily(() => import('./clickhouse')),
    duckdb: yield* lazily(() => import('./duckdb')),
    mongodb: yield* lazily(() => import('./mongodb')),
    mssql: yield* lazily(() => import('./mssql')),
    mysql: yield* lazily(() => import('./mysql')),
    oracle: yield* lazily(() => import('./oracle')),
    postgres: yield* lazily(() => import('./postgres')),
    sqlite: yield* lazily(() => import('./sqlite')),
  }

  return {
    of: (dialect: Dialect): Effect.Effect<Executor> => executors[dialect],
    postgres: executors.postgres,
  }
})

export class Executors extends Context.Service<
  Executors,
  Effect.Success<typeof make>
>()('connection/Executors') {
  static readonly layer = Layer.effect(this, make)
}
