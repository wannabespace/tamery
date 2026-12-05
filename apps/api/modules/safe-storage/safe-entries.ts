import { safeEntries } from '@tamery/db/schema'
import type { SafeEntry } from '@tamery/shared/ai/safe-storage'
import { and, asc, eq } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Db } from '~/platform/db'

const make = Effect.gen(function* makeSafeEntries() {
  const db = yield* Db

  return {
    add: (userId: string, { name, value }: SafeEntry) =>
      db
        .insert(safeEntries)
        .values({ name, userId, value })
        .onConflictDoNothing({ target: [safeEntries.userId, safeEntries.name] })
        .returning({ name: safeEntries.name })
        .pipe(Effect.map((added) => added.length > 0)),
    list: (userId: string) =>
      db
        .select({ createdAt: safeEntries.createdAt, name: safeEntries.name })
        .from(safeEntries)
        .where(eq(safeEntries.userId, userId))
        .orderBy(asc(safeEntries.name)),
    remove: (userId: string, name: string) =>
      db
        .delete(safeEntries)
        .where(and(eq(safeEntries.userId, userId), eq(safeEntries.name, name))),
    set: (userId: string, { name, value }: SafeEntry) =>
      db
        .insert(safeEntries)
        .values({ name, userId, value })
        .onConflictDoUpdate({
          set: { value },
          target: [safeEntries.userId, safeEntries.name],
        }),
    values: (userId: string) =>
      db
        .select({ name: safeEntries.name, value: safeEntries.value })
        .from(safeEntries)
        .where(eq(safeEntries.userId, userId)),
  }
})

export class SafeEntries extends Context.Service<
  SafeEntries,
  Effect.Success<typeof make>
>()('safe-storage/SafeEntries') {
  static readonly layer = Layer.effect(this, make)
}
