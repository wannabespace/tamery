import {
  chats,
  chatsMessages,
  chatsMessagesParts,
  chatsMessagesPartsSelectSchema,
} from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'
import { Schema } from 'effect'
import type { z } from 'zod'

import { authMiddleware, orpc } from '~/orpc'
import { createSyncOutputSchema, idIn, syncDiff } from '~/orpc/lib/sync'
import { Db } from '~/platform/db'

const output = createSyncOutputSchema(chatsMessagesPartsSelectSchema).array()

export const sync = orpc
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
    const owned = eq(chats.userId, context.user.id)
    const db = yield* Db
    const { newItems, missingIds } = yield* syncDiff({
      input,
      queries: {
        rows: (ids) =>
          db.use((query) =>
            query
              .select(getColumns(chatsMessagesParts))
              .from(chatsMessagesParts)
              .innerJoin(
                chatsMessages,
                eq(chatsMessagesParts.messageId, chatsMessages.id)
              )
              .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
              .where(and(owned, idIn(chatsMessagesParts.id, ids)))
          ),
        versions: db.use((query) =>
          query
            .select({
              id: chatsMessagesParts.id,
              updatedAt: chatsMessagesParts.updatedAt,
            })
            .from(chatsMessagesParts)
            .innerJoin(
              chatsMessages,
              eq(chatsMessagesParts.messageId, chatsMessages.id)
            )
            .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
            .where(owned)
        ),
      },
    })

    const result: z.infer<typeof output> = []

    for (const item of newItems) {
      result.push({
        type: 'insert',
        value: item,
      })
    }

    for (const item of missingIds) {
      result.push({
        key: item,
        type: 'delete',
      })
    }

    return result
  })
