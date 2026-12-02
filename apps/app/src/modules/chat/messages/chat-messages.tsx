import type { AppUIMessage } from '@tamery/ai/message'
import {
  MessageScroller,
  MessageScrollerButton,
  MessageScrollerContent,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from '@tamery/ui/components/message-scroller'
import { useRef } from 'react'

import { sqlRuns } from '../composer/sql-run'
import type { PromptMention } from '../mentions/prompt-mentions'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { ChatMessageRow } from './chat-message-row'
import { getProviderSwitches } from './provider-switch'
import { TurnRail } from './turn-rail'

export const ChatMessages = ({
  compactedThroughId,
  decide,
  isPending,
  isWorking,
  messages,
  onEdit,
  onRegenerate,
  runSkipped,
}: {
  compactedThroughId?: string
  decide?: ToolPartActions['decide']
  isPending: boolean
  isWorking: boolean
  messages: AppUIMessage[]
  onEdit?: (messageId: string, text: string, mentions: PromptMention[]) => void
  onRegenerate?: () => void
  runSkipped: NonNullable<ToolPartActions['skipped']>['run']
}) => {
  const transcriptRef = useRef<HTMLDivElement>(null)
  const last = messages.at(-1)
  const lastAsked = messages.findLast(({ role }) => role === 'user')
  const switches = getProviderSwitches(messages)
  const skipped = onEdit && {
    ran: new Set(
      messages.flatMap((message) =>
        sqlRuns(message).flatMap(({ toolCallId }) =>
          toolCallId ? [toolCallId] : []
        )
      )
    ),
    run: runSkipped,
  }
  return (
    // WARN(engine): Without the zero peek, visibility ignores the top 64px where a jump lands, and the turn rail repeats the jump.
    <MessageScrollerProvider autoScroll scrollPreviousItemPeek={0}>
      <MessageScroller ref={transcriptRef}>
        <MessageScrollerViewport>
          <MessageScrollerContent
            role="log"
            aria-label="Chat messages"
            // WARN(sync): Keep in sync with CHAT_COLUMN: the kit lint wants a static string here.
            className="mx-auto w-full max-w-2xl gap-6 p-3"
          >
            {messages.map((message) => {
              const isLast = message === last
              return (
                <ChatMessageRow
                  key={message.id}
                  actions={
                    isLast
                      ? { decide, isLive: isWorking, skipped }
                      : { isLive: false, skipped }
                  }
                  isCompactedThrough={
                    message.id === compactedThroughId && !isLast
                  }
                  isLast={isLast}
                  isLive={isWorking && isLast}
                  isPending={isPending && isLast && message.role === 'user'}
                  isWorking={isWorking}
                  message={message}
                  onEdit={onEdit}
                  onRegenerate={isLast ? onRegenerate : undefined}
                  replacesLater={message !== lastAsked}
                  switched={switches.get(message.id)}
                />
              )
            })}
          </MessageScrollerContent>
        </MessageScrollerViewport>
        <MessageScrollerButton className="absolute inset-x-0 bottom-3 mx-auto" />
        <TurnRail messages={messages} transcript={transcriptRef} />
      </MessageScroller>
    </MessageScrollerProvider>
  )
}
