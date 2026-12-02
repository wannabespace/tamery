import type { InitialQueryBuilder } from '@tanstack/react-db'
import { eq } from '@tanstack/react-db'

import type { getCollections } from '~/core/collections'

type Collections = ReturnType<typeof getCollections>

export const transcriptQuery =
  (
    {
      chatsMessagesCollection,
      chatsMessagesPartsCollection,
    }: Pick<
      Collections,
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
