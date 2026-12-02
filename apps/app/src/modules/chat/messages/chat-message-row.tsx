import type { AppUIMessage } from '@tamery/ai/message'
import { Message, MessageContent } from '@tamery/ui/components/message'
import { MessageScrollerItem } from '@tamery/ui/components/message-scroller'

import { sqlRuns } from '../composer/sql-run'
import type { PromptMention } from '../mentions/prompt-mentions'
import { SqlRunCard } from '../results/statement-part'
import type { ToolPartActions } from '../tools/chat-tool-types'
import { AgentParts, hasContent } from './agent-steps'
import { AnswerActions } from './answer-actions'
import type { SwitchText } from './provider-switch'
import { TranscriptNotice } from './transcript-notice'
import { UserMessage } from './user-message'

export const ChatMessageRow = ({
  actions,
  isCompactedThrough,
  isLast,
  isLive,
  isPending,
  isWorking,
  message,
  onEdit,
  onRegenerate,
  replacesLater,
  switched,
}: {
  actions: ToolPartActions
  isCompactedThrough: boolean
  isLast: boolean
  isLive: boolean
  isPending: boolean
  isWorking: boolean
  message: AppUIMessage
  onEdit?: (messageId: string, text: string, mentions: PromptMention[]) => void
  onRegenerate?: () => void
  replacesLater: boolean
  switched?: SwitchText
}) => {
  const [run] = sqlRuns(message)
  if (message.role === 'assistant' && !isLive && !hasContent(message.parts)) {
    return null
  }
  return (
    <MessageScrollerItem messageId={message.id}>
      {switched && (
        <TranscriptNotice>
          <span>
            {switched.map((piece, index) =>
              typeof piece === 'string' ? (
                piece
              ) : (
                // oxlint-disable-next-line react/no-array-index-key -- a fixed sentence, never reordered
                <span key={index} data-mask>
                  {piece.name}
                </span>
              )
            )}
          </span>
        </TranscriptNotice>
      )}
      {run && <SqlRunCard data={run} />}
      {message.role === 'user' && !run && (
        <UserMessage
          isWorking={isWorking}
          message={message}
          onEdit={
            onEdit && ((text, mentions) => onEdit(message.id, text, mentions))
          }
          replacesLater={replacesLater}
        />
      )}
      {message.role === 'assistant' && (
        <Message>
          <MessageContent data-mask>
            <AgentParts
              actions={actions}
              isWorking={isLive}
              parts={message.parts}
            />
            {!isLive && (
              <AnswerActions
                isLatest={isLast}
                message={message}
                onRegenerate={onRegenerate}
              />
            )}
          </MessageContent>
        </Message>
      )}
      {isPending && (
        <Message className="mt-2.5">
          <MessageContent>
            <span className="text-muted-foreground shimmer flex h-6 items-center text-xs">
              Thinking
            </span>
          </MessageContent>
        </Message>
      )}
      {isCompactedThrough && (
        <TranscriptNotice>Earlier messages summarized</TranscriptNotice>
      )}
    </MessageScrollerItem>
  )
}
