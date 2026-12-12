import { CurrentSession } from '@tamery/api-contract/context'
import { SyncChange } from '@tamery/api-contract/schemas'
import type { SyncPayload } from '@tamery/api-contract/schemas'
import { and, eq, getColumns } from 'drizzle-orm'
import type { InferSelectModel } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { Effect, Schema, Stream } from 'effect'

import { Db } from '~/platform/db'
import type { DatabaseFailure } from '~/platform/db'

import { idIn, syncDiff } from './sync-diff'

export { idIn, syncDiff } from './sync-diff'

export const createSync = <
  S extends Schema.Top & {
    readonly DecodingServices: never
    readonly Type: { readonly id: string }
  },
>(
  row: S,
  queries: (
    db: Db['Service'],
    userId: string
  ) => Parameters<
    typeof syncDiff<S['Type'], DatabaseFailure, never>
  >[0]['queries']
) => {
  const strip = Schema.decodeUnknownEffect(
    Schema.toType(Schema.mutable(Schema.Array(SyncChange(row))))
  )
  return Effect.fn('sync')(function* syncHandler(
    input: typeof SyncPayload.Type
  ) {
    const db = yield* Db
    const { user } = yield* CurrentSession
    const { updatedItems, newItems, missingIds } = yield* syncDiff({
      input,
      queries: queries(db, user.id),
    })

    // WARN(security): Parsing strips every column the schema does not list, a second guard after the query's own columns.
    return yield* strip([
      ...updatedItems.map((value) => ({ type: 'update', value })),
      ...newItems.map((value) => ({ type: 'insert', value })),
      ...missingIds.map((key) => ({ key, type: 'delete' })),
    ]).pipe(Effect.orDie)
  }, Db.orDie)
}

export const createUserScopedSync = <
  T extends PgTable &
    Record<'id' | 'userId', AnyPgColumn<{ data: string; notNull: true }>> &
    Record<'updatedAt', AnyPgColumn<{ data: Date; notNull: true }>>,
  S extends Schema.Top & {
    readonly DecodingServices: never
    readonly Type: { readonly id: string }
  },
>(
  table: T,
  row: S &
    NoInfer<
      [InferSelectModel<T>] extends [S['Type']]
        ? unknown
        : { 'every row field needs a table column of its type': never }
    >
) =>
  createSync<S>(row, (db, userId) => {
    const ownRows = eq(table.userId, userId)
    return {
      rows: (ids) =>
        db
          .select({ ...getColumns(table), id: table.id })
          .from(table)
          .where(and(ownRows, idIn(table.id, ids))),
      versions: db
        .select({ id: table.id, updatedAt: table.updatedAt })
        .from(table)
        .where(ownRows),
    }
  })

export const createEvents =
  <A, R>(
    channel: Effect.Effect<
      { subscribe: (key: string) => Stream.Stream<A> },
      never,
      R
    >
  ) =>
  () =>
    Stream.unwrap(
      Effect.gen(function* eventsHandler() {
        const events = yield* channel
        const { user } = yield* CurrentSession
        return events.subscribe(user.id)
      })
    )
