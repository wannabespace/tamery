import type { InferSchemaInput } from '@orpc/server'
import { asyncIteratorObject } from '@orpc/server'
import { and, eq, getColumns } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'
import { Effect, Schema } from 'effect'
import type { z } from 'zod'

import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { idIn, syncDiff } from './sync-diff'
import type { createSyncPublisher } from './sync-publisher'

export { idIn, syncDiff } from './sync-diff'
export { createSyncOutputSchema, createSyncPublisher } from './sync-publisher'

export const createSync = <
  O extends z.ZodType<{ type: 'insert' | 'update' | 'delete' }[]>,
>(
  output: O,
  queries: (
    db: Db['Service'],
    userId: string
  ) => Parameters<typeof syncDiff<{ id: string }, never, never>>[0]['queries']
) =>
  orpc
    .use(authMiddleware)
    .input(
      Schema.Array(
        Schema.Struct({
          id: Schema.String.check(Schema.isUUID(7)),
          updatedAt: Schema.Date,
        })
      )
    )
    .output(output)
    .effect(function* syncHandler({ input, context }) {
      const db = yield* Db
      const { updatedItems, newItems, missingIds } = yield* syncDiff({
        input,
        queries: queries(db, context.user.id),
      })

      return [
        ...updatedItems.map((value) => ({ type: 'update', value })),
        ...newItems.map((value) => ({ type: 'insert', value })),
        ...missingIds.map((key) => ({ key, type: 'delete' })),
      ] as InferSchemaInput<O>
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

export const createEventsEndpoint = <
  O extends z.ZodType<{ type: 'insert' | 'update' | 'delete' }>,
>(
  output: O,
  publisher: ReturnType<typeof createSyncPublisher<O>>
) =>
  orpc
    .use(authMiddleware)
    .output(asyncIteratorObject(output))
    .handler(async function* eventsHandler({ context, signal, lastEventId }) {
      const events = Effect.runSyncWith(context['effect/context'])(publisher)
      for await (const payload of events.subscribe(context.user.id, {
        lastEventId,
        signal,
      })) {
        yield payload
      }
    })
