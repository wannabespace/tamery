import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages } from '@tamery/ai/message'
import { Effect } from 'effect'

import { ApiClient } from '~/core/api/api'

import { getChatInstance } from '../session/chat-client'
import { getStoredMessages } from '../session/stored-messages'
import type { Chat } from '../sync'
import { getChatStatus } from './chat-status'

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
    (yield* Effect.andThen(ApiClient, (api) =>
      api.IsChatRunning({ chatId: chat.id })
    ))
  return getChatStatus({
    errored: instance.status === 'error',
    messages: mergeMessages(stored, instance.messages),
    running,
  })
})
