import { omit } from '@tamery/shared/utils'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'

import { capture } from '~/core/chat/capture'
import { useChatCore } from '~/core/chat/chat-core'
import { userMessage } from '~/core/chat/chat-instance'
import { chatToolRuns } from '~/core/chat/chat-tools'
import { getCollections } from '~/core/collections'

export const useChatSession = ({
  chatId,
  connectionResourceId,
}: {
  chatId: string
  connectionResourceId: string
}) => {
  const core = useChatCore({
    chatId,
    collections: getCollections(),
    connectionResourceId,
  })
  const {
    displayMessages,
    halt,
    isWorking,
    lastAsked,
    messages,
    regenerate,
    sendMessage,
  } = core

  const send = async (text: string) => {
    capture('ai_chat_message_sent', {
      attachments: 0,
      interrupted: isWorking,
      queued: false,
    })
    if (isWorking) {
      await halt()
    }
    await sendMessage(userMessage(text))
  }

  return {
    ...core,
    messages: displayMessages,
    resume: () => {
      capture('ai_chat_continued')
      void sendMessage(userMessage('Continue'))
    },
    retry: () => {
      const isContinuation = lastAssistantMessageIsCompleteWithToolCalls({
        messages,
      })
      capture('ai_chat_retried', { continuation: isContinuation })
      // WARN(contract): Regenerating a turn whose steps already ran (an `execute` included) would run them again.
      if (isContinuation) {
        chatToolRuns.proceed(chatId)
        void sendMessage()
        return
      }
      if (messages.length > 0) {
        void regenerate()
        return
      }
      if (lastAsked) {
        void sendMessage({
          ...lastAsked,
          metadata: omit(lastAsked.metadata ?? {}, ['stopped']),
        })
      }
    },
    send,
    stop: () => {
      capture('ai_chat_stopped')
      void halt()
    },
  }
}
