import { db } from '@tamery/db'
import type { relations } from '@tamery/db'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Context, Effect, Exit, Layer } from 'effect'

export type Query = NodePgDatabase<typeof relations>

// WARN: Never detach DB work from a transaction body (`forkDetach`): it inherits this handle and writes through the released client after commit.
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
              Effect.callback<A, E>((resume, signal) => {
                const settled = (async () => {
                  try {
                    resume(
                      await db.transaction(async (tx) => {
                        const exit = await Effect.runPromiseExitWith(
                          Context.add(context, CurrentTransaction, tx)
                        )(run, { signal })
                        if (Exit.isFailure(exit)) {
                          throw exit
                        }
                        return exit
                      })
                    )
                  } catch (error) {
                    resume(
                      Exit.isExit(error)
                        ? (error as Exit.Exit<A, E>)
                        : Effect.die(error)
                    )
                  }
                })()
                // WARN: An interrupted caller waits for the rollback, so the body never outlives the caller's scope or the runtime.
                return Effect.promise(() => settled)
              })
            )
      ),
    use: (query) =>
      Effect.andThen(CurrentTransaction, (current) =>
        Effect.promise(() => query(current ?? db))
      ),
  })
}
