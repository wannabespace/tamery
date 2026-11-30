import { db } from '@tamery/db'
import type { relations } from '@tamery/db'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Context, Effect, Exit, Layer } from 'effect'

export type Query = NodePgDatabase<typeof relations>

const CurrentTransaction = Context.Reference<Query | null>(
  'platform/Db/CurrentTransaction',
  { defaultValue: () => null }
)

export class Db extends Context.Service<
  Db,
  {
    readonly transaction: <A, E, R>(
      run: Effect.Effect<A, E, R>
    ) => Effect.Effect<A, E, R>
    readonly use: <A>(query: (db: Query) => Promise<A>) => Effect.Effect<A>
  }
>()('platform/Db') {
  static readonly layer = Layer.succeed(this, {
    transaction: <A, E, R>(run: Effect.Effect<A, E, R>) =>
      Effect.andThen(CurrentTransaction, (current) =>
        current
          ? run
          : Effect.andThen(Effect.context<R>(), (context) =>
              // WARN: The body runs to its end on its own fiber: interrupting the caller neither cancels a statement nor rolls back, so a started transaction always commits or rolls back by its own outcome.
              Effect.promise(async () => {
                try {
                  return await db.transaction(async (tx) => {
                    const exit = await Effect.runPromiseExitWith(
                      Context.add(context, CurrentTransaction, tx)
                    )(run)
                    if (Exit.isFailure(exit)) {
                      throw exit
                    }
                    return exit
                  })
                } catch (error) {
                  if (Exit.isExit(error)) {
                    return error as Exit.Exit<A, E>
                  }
                  throw error
                }
              }).pipe(Effect.flatten)
            )
      ),
    use: (query) =>
      Effect.andThen(CurrentTransaction, (current) =>
        Effect.promise(() => query(current ?? db))
      ),
  })
}
