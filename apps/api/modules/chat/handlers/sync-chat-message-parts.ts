import { ChatRpcs } from '@tamery/api-contract/chat'
import { ChatMessagePartRow } from '@tamery/api-contract/chat/schemas'
import { chats, chatsMessages, chatsMessagesParts } from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'

import { createSync, idIn } from '~/rpc/sync'

export const syncChatMessagePartsHandler = ChatRpcs.toLayerHandler(
  'SyncChatMessageParts',
  createSync(ChatMessagePartRow, (database, userId) => {
    const owned = eq(chats.userId, userId)
    const ofMessage = eq(chatsMessagesParts.messageId, chatsMessages.id)
    const ofChat = eq(chatsMessages.chatId, chats.id)
    return {
      rows: (ids) =>
        database
          .select(getColumns(chatsMessagesParts))
          .from(chatsMessagesParts)
          .innerJoin(chatsMessages, ofMessage)
          .innerJoin(chats, ofChat)
          .where(and(owned, idIn(chatsMessagesParts.id, ids))),
      versions: database
        .select({
          id: chatsMessagesParts.id,
          updatedAt: chatsMessagesParts.updatedAt,
        })
        .from(chatsMessagesParts)
        .innerJoin(chatsMessages, ofMessage)
        .innerJoin(chats, ofChat)
        .where(owned),
    }
  })
)
