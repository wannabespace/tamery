import { AiChat02Icon } from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { ChatDataParts } from '@tamery/ai/tools'
import { Button } from '@tamery/ui/components/button'
import { eq, useLiveQuery } from '@tanstack/react-db'

import { useCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'

import { openChat } from '../open-chat'

export const ChatSender = ({ sender }: { sender: ChatDataParts['sender'] }) => {
  const { chatsCollection } = useCollections()
  const { data: chat } = useLiveQuery(
    (q) =>
      q
        .from({ row: chatsCollection })
        .where(({ row }) => eq(row.id, sender.chatId))
        .findOne(),
    [sender.chatId]
  )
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
