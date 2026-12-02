import type { RedisPublisher } from '@orpc/publisher/redis'
import { keepAlive } from '@tamery/shared/rpc'
import { and, eq, getColumns } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { Effect, Stream } from 'effect'
import type { z } from 'zod'

import { Db } from '~/platform/db'
import type { Publisher } from '~/platform/publisher'

import { CurrentSession } from './context'
import type { SyncPayload } from './schemas'
import { idIn, syncDiff } from './sync-diff'

export { idIn, syncDiff } from './sync-diff'
export { createSyncOutputSchema, createSyncPublisher } from './sync-publisher'

export const createSync = <
  O extends z.ZodType<{ type: 'insert' | 'update' | 'delete' }[]>,
>(
  _output: O,
  queries: (
    db: Db['Service'],
    userId: string
  ) => Parameters<typeof syncDiff<{ id: string }, never, never>>[0]['queries']
) =>
  Effect.fn('sync')(function* syncHandler(input: typeof SyncPayload.Type) {
    const db = yield* Db
    const { user } = yield* CurrentSession
    const { updatedItems, newItems, missingIds } = yield* syncDiff({
      input,
      queries: queries(db, user.id),
    })

    return [
      ...updatedItems.map((value) => ({ type: 'update', value })),
      ...newItems.map((value) => ({ type: 'insert', value })),
      ...missingIds.map((key) => ({ key, type: 'delete' })),
    ] as z.input<O>
  })

export const createUserScopedSync = <
  O extends z.ZodType<{ type: 'insert' | 'update' | 'delete' }[]>,
>(
  table: PgTable &
    Record<'id' | 'userId', AnyPgColumn<{ data: string; notNull: true }>> &
    Record<'updatedAt', AnyPgColumn<{ data: Date; notNull: true }>>,
  output: O
) =>
  createSync(output, (db, userId) => {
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
  <T extends { type: 'insert' | 'update' | 'delete' }>(
    publisher: Effect.Effect<
      RedisPublisher<Record<string, T>>,
      never,
      Publisher
    >
  ) =>
  () =>
    Stream.unwrap(
      Effect.gen(function* eventsHandler() {
        const events = yield* publisher
        const { user } = yield* CurrentSession
        const controller = yield* Effect.acquireRelease(
          Effect.sync(() => new AbortController()),
          (aborted) => Effect.sync(() => aborted.abort())
        )
        return keepAlive(
          Stream.fromAsyncIterable(
            events.subscribe(user.id, { signal: controller.signal }),
            (cause) => cause
          ).pipe(Stream.orDie)
        )
      })
    )
