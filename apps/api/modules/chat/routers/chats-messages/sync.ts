import { chats, chatsMessages } from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'

import { createSync, idIn } from '~/orpc/lib/legacy-sync'

import { chatsMessagesOutput } from '../../publishers'

export const sync = createSync(chatsMessagesOutput.array(), (db, userId) => {
  const owned = eq(chats.userId, userId)
  return {
    rows: (ids) =>
      db
        .select(getColumns(chatsMessages))
        .from(chatsMessages)
        .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
        .where(and(owned, idIn(chatsMessages.id, ids))),
    versions: db
      .select({ id: chatsMessages.id, updatedAt: chatsMessages.updatedAt })
      .from(chatsMessages)
      .innerJoin(chats, eq(chatsMessages.chatId, chats.id))
      .where(owned),
  }
})
