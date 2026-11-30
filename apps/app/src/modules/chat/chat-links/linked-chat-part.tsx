import { AiChat02Icon, ArrowUpRight01Icon } from '@hugeicons/core-free-icons'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { eq, useLiveQuery } from '@tanstack/react-db'

import { useCollections } from '~/core/collections'
import { posthog } from '~/lib/posthog'

import { ChatDisclosure } from '../messages/chat-disclosure'
import { openChat } from '../open-chat'
import type { ChatToolPart } from '../tools/chat-tool-types'
import { getStatus, isRunning } from '../tools/tool-status'
import { LinkedChatStatus } from './linked-chat-status'

type MessageChatPart = Extract<ChatToolPart, { type: 'tool-message_chat' }>

export const LinkedChatPart = ({
  isLive,
  part,
}: {
  isLive: boolean
  part: MessageChatPart
}) => {
  const { chatsCollection } = useCollections()
  const chatId = part.input?.chatId ?? null
  const { data: chat } = useLiveQuery(
    (q) =>
      chatId === null
        ? null
        : q
            .from({ row: chatsCollection })
            .where(({ row }) => eq(row.id, chatId))
            .findOne(),
    [chatId]
  )
  const running = isRunning(part, isLive)

  return (
    <ChatDisclosure
      icon={AiChat02Icon}
      label={`${running ? 'Messaging' : 'Messaged'} ${chat ? chat.title || 'New Chat' : 'a chat'}`}
      live={running}
      status={
        !running &&
        (chat && part.state === 'output-available' ? (
          <LinkedChatStatus chat={chat} />
        ) : (
          getStatus(part, isLive)
        ))
      }
      action={
        chat && (
          <IconButton
            icon={ArrowUpRight01Icon}
            label="Open the chat"
            side="top"
            size="icon-2xs"
            variant="ghost-muted"
            onClick={() => {
              posthog.capture('ai_chat_linked_chat_opened', { side: 'sender' })
              openChat(chat.connectionResourceId, chat.id)
            }}
          />
        )
      }
    >
      <p
        data-mask
        className="text-muted-foreground text-xs whitespace-pre-wrap"
      >
        {part.input?.message}
      </p>
      {part.state === 'output-error' && (
        <p data-mask className="text-destructive text-xs whitespace-pre-wrap">
          {part.errorText}
        </p>
      )}
    </ChatDisclosure>
  )
}
