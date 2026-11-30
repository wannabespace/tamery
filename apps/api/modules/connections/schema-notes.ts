import { schemaNotes } from '@tamery/db/schema/schema-notes'
import { SchemaNoteNotFound } from '@tamery/shared/errors/connections'
import { and, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

import { schemaNotesPublisher } from './publishers'
import { ConnectionResources } from './resources'

type Insert = typeof schemaNotes.$inferInsert

const make = Effect.gen(function* makeSchemaNotes() {
  const db = yield* Db
  const noteEvents = yield* schemaNotesPublisher
  const resources = yield* ConnectionResources

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt' | 'userId'>
    ) {
      yield* resources.requireMember(userId, input.connectionResourceId)
      const [inserted] = yield* db.use((query) =>
        query
          .insert(schemaNotes)
          .values({ ...input, userId })
          .onConflictDoNothing()
          .returning()
      )
      if (inserted) {
        yield* Effect.sync(() => {
          noteEvents.publish(userId, {
            type: 'insert',
            value: inserted,
          })
        })
      }
      return inserted
    }),
    remove: Effect.fn(function* remove(userId: string, id: string) {
      yield* db.use((query) =>
        query
          .delete(schemaNotes)
          .where(and(eq(schemaNotes.userId, userId), eq(schemaNotes.id, id)))
      )
      yield* Effect.sync(() => {
        noteEvents.publish(userId, { key: id, type: 'delete' })
      })
    }),
    update: Effect.fn(function* update(
      userId: string,
      { id, ...changes }: { id: string; note?: string }
    ) {
      const [updated] = yield* db.use((query) =>
        query
          .update(schemaNotes)
          .set({ ...changes, updatedAt: new Date() })
          .where(and(eq(schemaNotes.id, id), eq(schemaNotes.userId, userId)))
          .returning()
      )
      if (!updated) {
        return yield* Effect.fail(new SchemaNoteNotFound())
      }
      yield* Effect.sync(() => {
        noteEvents.publish(userId, { type: 'update', value: updated })
      })
      return updated
    }),
  }
})

export class SchemaNotes extends Context.Service<
  SchemaNotes,
  Effect.Success<typeof make>
>()('connections/SchemaNotes') {
  static readonly layer = Layer.effect(this, make)
}
