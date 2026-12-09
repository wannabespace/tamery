import { AiChat02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatDataParts } from '@tamery/ai/tools'
import { Button } from '@tamery/ui/components/button'

import { posthog } from '~/core/analytics/posthog'

import { openChat } from '../open-chat'
import { useStoredChat } from '../session/use-stored-chat'

export const ChatSender = ({ sender }: { sender: ChatDataParts['sender'] }) => {
  const chat = useStoredChat(sender.chatId)
  return (
    <Button
      size="xs"
      variant="ghost-muted"
      disabled={!chat}
      onClick={() => {
        if (!chat) {
          return
        }
        posthog.capture('ai_chat_linked_chat_opened', { side: 'recipient' })
        openChat(chat.connectionResourceId, chat.id)
      }}
    >
      <HugeiconsIcon icon={AiChat02Icon} strokeWidth={2} />
      From
      <span data-mask className="truncate">
        {chat?.title || sender.title || 'another chat'}
      </span>
    </Button>
  )
}
