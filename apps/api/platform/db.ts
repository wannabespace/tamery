import { db, relations } from '@tamery/db'
import { drizzle } from 'drizzle-orm/node-postgres'
import type { NodePgDatabase } from 'drizzle-orm/node-postgres'
import { Context, Effect, Exit, Layer } from 'effect'

export type Query = NodePgDatabase<typeof relations>

const CurrentTransaction = Context.Reference<Query | null>(
  'platform/Db/CurrentTransaction',
  { defaultValue: () => null }
)

const begin = Effect.promise(async () => {
  const client = await db.$client.connect()
  await client.query('BEGIN')
  return client
})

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
    transaction: (run) =>
      Effect.andThen(CurrentTransaction, (current) =>
        current
          ? run
          : Effect.acquireUseRelease(
              begin,
              (client) =>
                Effect.provideService(
                  run,
                  CurrentTransaction,
                  drizzle({ client, relations })
                ),
              (client, exit) =>
                Effect.promise(() =>
                  client.query(Exit.isSuccess(exit) ? 'COMMIT' : 'ROLLBACK')
                ).pipe(
                  Effect.onExit((ended) =>
                    Effect.sync(() => client.release(Exit.isFailure(ended)))
                  )
                )
            )
      ),
    use: (query) =>
      Effect.andThen(CurrentTransaction, (current) =>
        Effect.promise(() => query(current ?? db))
      ),
  })
}
