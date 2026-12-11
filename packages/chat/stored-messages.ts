import { messagesFromPartRows } from '@tamery/ai/message'

import type { ChatCollections } from './transcript-query'

export const getStoredMessages = (
  {
    chatsMessagesCollection,
    chatsMessagesPartsCollection,
  }: Pick<
    ChatCollections,
    'chatsMessagesCollection' | 'chatsMessagesPartsCollection'
  >,
  chatId: string
) => {
  const messages = new Map(
    chatsMessagesCollection.toArray
      .filter((message) => message.chatId === chatId)
      .map((message) => [message.id, message])
  )
  return messagesFromPartRows(
    chatsMessagesPartsCollection.toArray
      .flatMap(({ messageId, order, part }) => {
        const message = messages.get(messageId)
        return message ? [{ ...message, messageId, order, part }] : []
      })
      .toSorted(
        (a, b) =>
          a.createdAt.getTime() - b.createdAt.getTime() ||
          a.messageId.localeCompare(b.messageId)
      )
  )
}
