import { queries } from '@tamery/db/schema/queries'
import { SavedQueryNotFound } from '@tamery/shared/errors/queries'
import { and, desc, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { ConnectionResources } from '~/modules/connections'
import { Db } from '~/platform/db'

import { publisher } from './publisher'

type Insert = typeof queries.$inferInsert

const make = Effect.gen(function* makeQueries() {
  const db = yield* Db
  const queryEvents = yield* publisher
  const resources = yield* ConnectionResources

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt' | 'userId'>
    ) {
      yield* resources.requireMember(userId, input.connectionResourceId)
      const [inserted] = yield* db.use((query) =>
        query
          .insert(queries)
          .values({ ...input, userId })
          .onConflictDoNothing()
          .returning()
      )
      if (inserted) {
        yield* Effect.sync(() => {
          queryEvents.publish(userId, { type: 'insert', value: inserted })
        })
      }
      return inserted
    }),
    list: (userId: string) =>
      db.use((query) =>
        query
          .select()
          .from(queries)
          .where(eq(queries.userId, userId))
          .orderBy(desc(queries.createdAt))
      ),
    remove: Effect.fn(function* remove(userId: string, id: string) {
      yield* db.use((query) =>
        query
          .delete(queries)
          .where(and(eq(queries.userId, userId), eq(queries.id, id)))
      )
      yield* Effect.sync(() => {
        queryEvents.publish(userId, { key: id, type: 'delete' })
      })
    }),
    update: Effect.fn(function* update(
      userId: string,
      { id, ...changes }: { id: string; name?: string }
    ) {
      const [updated] = yield* db.use((query) =>
        query
          .update(queries)
          .set({ ...changes, updatedAt: new Date() })
          .where(and(eq(queries.id, id), eq(queries.userId, userId)))
          .returning()
      )
      if (!updated) {
        return yield* Effect.fail(new SavedQueryNotFound())
      }
      yield* Effect.sync(() => {
        queryEvents.publish(userId, { type: 'update', value: updated })
      })
      return updated
    }),
  }
})

export class Queries extends Context.Service<
  Queries,
  Effect.Success<typeof make>
>()('queries/Queries') {
  static readonly layer = Layer.effect(this, make)
}
