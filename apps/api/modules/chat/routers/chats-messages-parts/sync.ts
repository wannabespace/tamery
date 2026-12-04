import { chats, chatsMessages, chatsMessagesParts } from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'

import { createSync, idIn } from '~/orpc/lib/legacy-sync'

import { chatsMessagesPartsOutput } from '../../publishers'

export const sync = createSync(
  chatsMessagesPartsOutput.array(),
  (db, userId) => {
    const owned = eq(chats.userId, userId)
    const ofMessage = eq(chatsMessagesParts.messageId, chatsMessages.id)
    const ofChat = eq(chatsMessages.chatId, chats.id)
    return {
      rows: (ids) =>
        db
          .select(getColumns(chatsMessagesParts))
          .from(chatsMessagesParts)
          .innerJoin(chatsMessages, ofMessage)
          .innerJoin(chats, ofChat)
          .where(and(owned, idIn(chatsMessagesParts.id, ids))),
      versions: db
        .select({
          id: chatsMessagesParts.id,
          updatedAt: chatsMessagesParts.updatedAt,
        })
        .from(chatsMessagesParts)
        .innerJoin(chatsMessages, ofMessage)
        .innerJoin(chats, ofChat)
        .where(owned),
    }
  }
)
