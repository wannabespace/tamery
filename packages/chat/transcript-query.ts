import type {
  ChatMessagePartRow,
  ChatMessageRow,
  ChatRow,
} from '@tamery/api-contract/chat/schemas'
import type { Collection, InitialQueryBuilder } from '@tanstack/react-db'
import { eq } from '@tanstack/react-db'
import type { Schema, Types } from 'effect'

type Synced<S extends Schema.Top> = Types.Mutable<Omit<S['Type'], 'userId'>>

export interface ChatCollections {
  chatsCollection: Collection<Synced<typeof ChatRow>, string | number>
  chatsMessagesCollection: Collection<
    Synced<typeof ChatMessageRow>,
    string | number
  >
  chatsMessagesPartsCollection: Collection<
    Synced<typeof ChatMessagePartRow>,
    string | number
  >
}

export const transcriptQuery =
  (
    {
      chatsMessagesCollection,
      chatsMessagesPartsCollection,
    }: Pick<
      ChatCollections,
      'chatsMessagesCollection' | 'chatsMessagesPartsCollection'
    >,
    chatId: string
  ) =>
  (q: InitialQueryBuilder) =>
    q
      .from({ messages: chatsMessagesCollection })
      .innerJoin(
        { parts: chatsMessagesPartsCollection },
        ({ messages, parts }) => eq(parts.messageId, messages.id)
      )
      .where(({ messages }) => eq(messages.chatId, chatId))
      .orderBy(({ messages }) => messages.createdAt, 'asc')
      .select(({ messages, parts }) => ({
        messageId: messages.id,
        metadata: messages.metadata,
        order: parts.order,
        part: parts.part,
        role: messages.role,
      }))
