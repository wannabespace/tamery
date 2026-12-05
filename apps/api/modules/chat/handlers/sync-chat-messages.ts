import { ChatRpcs } from '@tamery/api-contract/chat'
import { ChatMessageRow } from '@tamery/api-contract/chat/schemas'
import { chats, chatsMessages } from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'

import { createSync, idIn } from '~/rpc/sync'

export const syncChatMessagesHandler = ChatRpcs.toLayerHandler(
  'SyncChatMessages',
  createSync(ChatMessageRow, (database, userId) => {
    const owned = eq(chats.userId, userId)
    return {
      rows: (ids) =>
        database
          .select(getColumns(chatsMessages))
          .from(chatsMessages)
          .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
          .where(and(owned, idIn(chatsMessages.id, ids))),
      versions: database
        .select({
          id: chatsMessages.id,
          updatedAt: chatsMessages.updatedAt,
        })
        .from(chatsMessages)
        .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
        .where(owned),
    }
  })
)
