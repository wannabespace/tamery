import {
  chats,
  chatsMessages,
  chatsMessagesSelectSchema,
} from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'
import { Schema } from 'effect'
import type { z } from 'zod'

import { authMiddleware, orpc } from '~/orpc'
import { createSyncOutputSchema, idIn, syncDiff } from '~/orpc/lib/sync'
import { Db } from '~/platform/db'

const output = createSyncOutputSchema(chatsMessagesSelectSchema).array()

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
    const { updatedItems, newItems, missingIds } = yield* syncDiff({
      input,
      queries: {
        rows: (ids) =>
          db.use((query) =>
            query
              .select(getColumns(chatsMessages))
              .from(chatsMessages)
              .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
              .where(and(owned, idIn(chatsMessages.id, ids)))
          ),
        versions: db.use((query) =>
          query
            .select({
              id: chatsMessages.id,
              updatedAt: chatsMessages.updatedAt,
            })
            .from(chatsMessages)
            .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
            .where(owned)
        ),
      },
    })

    const result: z.infer<typeof output> = []

    for (const item of updatedItems) {
      result.push({
        type: 'update',
        value: item,
      })
    }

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
