import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages, messagesFromPartRows } from '@tamery/ai/message'
import { SilentFailures } from '@tamery/shared/rpc-client'
import { Effect } from 'effect'

import { getCollections } from '~/core/collections'
import { api } from '~/lib/api'

import { getChatInstance } from '../session/chat-instance'
import type { Chat } from '../sync'
import { getChatStatus } from './chat-status'

export const getStoredMessages = (chatId: string) => {
  const { chatsMessagesCollection, chatsMessagesPartsCollection } =
    getCollections()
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

export const readChatStatus = Effect.fn(function* readChatStatus(
  chat: Pick<Chat, 'connectionResourceId' | 'id'>,
  stored: AppUIMessage[] = getStoredMessages(chat.id)
) {
  const instance = getChatInstance({
    chatId: chat.id,
    connectionResourceId: chat.connectionResourceId,
  })
  const running =
    instance.status === 'submitted' ||
    instance.status === 'streaming' ||
    (yield* api.ai
      .chatRunning({ chatId: chat.id })
      .pipe(Effect.provideService(SilentFailures, true)))
  return getChatStatus({
    errored: instance.status === 'error',
    messages: mergeMessages(stored, instance.messages),
    running,
  })
})
