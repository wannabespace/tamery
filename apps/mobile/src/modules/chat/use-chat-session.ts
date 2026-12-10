import { userMessage } from '@tamery/chat/session'

import { capture } from '~/core/chat/capture'
import { useChatCore } from '~/core/chat/client'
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

  return {
    ...core,
    messages: core.displayMessages,
    send: async (text: string) => {
      capture('ai_chat_message_sent', {
        attachments: 0,
        interrupted: core.isWorking,
        queued: false,
      })
      if (core.isWorking) {
        await core.halt()
      }
      await core.sendMessage(userMessage(text))
    },
  }
}
