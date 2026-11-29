import type { InferSchemaInput } from '@orpc/server'
import { asyncIteratorObject } from '@orpc/server'
import { db } from '@tamery/db'
import type { Type } from 'arktype'
import { type } from 'arktype'
import { and, eq, getColumns } from 'drizzle-orm'
import type { AnyPgColumn, PgTable } from 'drizzle-orm/pg-core'

import { authMiddleware, orpc } from '~/orpc'

import { idIn, syncDiff } from './sync-diff'
import type { createSyncPublisher } from './sync-publisher'

export { idIn, syncDiff } from './sync-diff'
export { createSyncOutputSchema, createSyncPublisher } from './sync-publisher'

export const createUserScopedSync = <
  O extends Type<{ type: 'insert' | 'update' | 'delete' }[]>,
>(
  table: PgTable &
    Record<'id' | 'userId', AnyPgColumn<{ data: string; notNull: true }>> &
    Record<'updatedAt', AnyPgColumn<{ data: Date; notNull: true }>>,
  output: O
) =>
  orpc
    .use(authMiddleware)
    .input(type({ id: 'string.uuid.v7', updatedAt: 'Date' }).array())
    .output(output)
    .handler(async ({ input, context }) => {
      const ownRows = eq(table.userId, context.user.id)
      const { updatedItems, newItems, missingIds } = await syncDiff({
        input,
        queries: {
          rows: (ids) =>
            db
              .select({ ...getColumns(table), id: table.id })
              .from(table)
              .where(and(ownRows, idIn(table.id, ids))),
          versions: () =>
            db
              .select({ id: table.id, updatedAt: table.updatedAt })
              .from(table)
              .where(ownRows),
        },
      })

      return [
        ...updatedItems.map((value) => ({ type: 'update', value })),
        ...newItems.map((value) => ({ type: 'insert', value })),
        ...missingIds.map((key) => ({ key, type: 'delete' })),
      ] as InferSchemaInput<O>
    })

export const createEventsEndpoint = <
  O extends Type<{ type: 'insert' | 'update' | 'delete' }>,
>(
  output: O,
  publisher: ReturnType<typeof createSyncPublisher<O>>
) =>
  orpc
    .use(authMiddleware)
    .output(asyncIteratorObject(output))
    .handler(async function* eventsHandler({ context, signal, lastEventId }) {
      for await (const payload of publisher.subscribe(context.user.id, {
        lastEventId,
        signal,
      })) {
        yield payload as O['inferIn'] extends infer TPayload ? TPayload : never
      }
    })
