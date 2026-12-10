import { userMessage } from '@tamery/chat/user-message'
import { useSubscription } from 'seitu/react'

import { capture } from '~/core/chat/capture'
import { useChatCore } from '~/core/chat/client'
import { limitWaits } from '~/core/chat/limit-waits'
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

  const limitWait =
    useSubscription(limitWaits, { selector: (waits) => waits[chatId] }) ?? null

  return {
    ...core,
    limitWait,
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
