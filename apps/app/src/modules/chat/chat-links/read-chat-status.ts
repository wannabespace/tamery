import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages } from '@tamery/ai/message'

import { getCollections } from '~/core/collections'
import { orpc } from '~/lib/orpc'

import { getChatInstance } from '../session/chat-instance'
import type { Chat } from '../sync'
import { getChatStatus } from './chat-status'

const getStoredMessages = (chatId: string): AppUIMessage[] => {
  const { chatsMessagesCollection, chatsMessagesPartsCollection } =
    getCollections()
  const parts = Map.groupBy(
    chatsMessagesPartsCollection.toArray.toSorted((a, b) => a.order - b.order),
    ({ messageId }) => messageId
  )
  return chatsMessagesCollection.toArray
    .filter((message) => message.chatId === chatId)
    .toSorted((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
    .map(({ id, metadata, role }) => ({
      id,
      metadata: metadata ?? undefined,
      parts: (parts.get(id) ?? []).map(({ part }) => part),
      role,
    }))
}

export const readChatStatus = async (
  chat: Pick<Chat, 'connectionResourceId' | 'id'>
) => {
  const instance = getChatInstance({
    chatId: chat.id,
    connectionResourceId: chat.connectionResourceId,
  })
  const running =
    instance.status === 'submitted' ||
    instance.status === 'streaming' ||
    (await orpc.ai.chatRunning.call(
      { chatId: chat.id },
      { context: { silent: true } }
    ))
  return getChatStatus({
    errored: instance.status === 'error',
    last:
      mergeMessages(getStoredMessages(chat.id), instance.messages).at(-1) ??
      null,
    running,
  })
}
