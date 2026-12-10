import {
  Copy01Icon,
  RepeatIcon,
  ThumbsDownIcon,
  ThumbsUpIcon,
} from '@hugeicons/core-free-icons'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import { cn } from '@tamery/ui/utils/cn'
import { copy } from '@tamery/ui/utils/copy'
import { useState } from 'react'

import { posthog } from '~/core/analytics/posthog'
import { rpc } from '~/core/api/rpc'

import { AnswerDetails } from './answer-details'
import { MESSAGE_ACTIONS_CLASS } from './message-actions'

export const AnswerActions = ({
  isLatest,
  message,
  onRegenerate,
}: {
  isLatest: boolean
  message: AppUIMessage
  onRegenerate?: () => void
}) => {
  const stored = message.metadata?.rating ?? null
  const [rating, setRating] = useState(stored)
  const [synced, setSynced] = useState(stored)
  if (synced !== stored) {
    setSynced(stored)
    setRating(stored)
  }
  const text = textFromMessage(message)
  const rate = (pressed: 'down' | 'up') => {
    const next = pressed === rating ? null : pressed
    setRating(next)
    posthog.capture('ai_chat_answer_rated', {
      model: message.metadata?.model,
      rating: next ?? 'none',
    })
    rpc.RateChatMessage.call({ id: message.id, rating: next }).catch(() =>
      setRating(rating)
    )
  }

  return (
    <div
      className={cn(
        MESSAGE_ACTIONS_CLASS,
        '-mt-3 -ml-1',
        !isLatest && 'opacity-0'
      )}
    >
      {text && (
        <IconButton
          variant="ghost-muted"
          size="icon-xs"
          icon={Copy01Icon}
          label="Copy answer"
          onClick={() => {
            posthog.capture('ai_chat_message_copied', { role: 'assistant' })
            void copy(text, 'Copied')
          }}
        />
      )}
      {onRegenerate && (
        <IconButton
          variant="ghost-muted"
          size="icon-xs"
          icon={RepeatIcon}
          label="Regenerate"
          onClick={onRegenerate}
        />
      )}
      <IconButton
        variant={rating === 'up' ? 'ghost' : 'ghost-muted'}
        size="icon-xs"
        icon={ThumbsUpIcon}
        label="Good answer"
        aria-pressed={rating === 'up'}
        onClick={() => rate('up')}
      />
      <IconButton
        variant={rating === 'down' ? 'ghost' : 'ghost-muted'}
        size="icon-xs"
        icon={ThumbsDownIcon}
        label="Bad answer"
        aria-pressed={rating === 'down'}
        onClick={() => rate('down')}
      />
      {message.metadata && <AnswerDetails metadata={message.metadata} />}
    </div>
  )
}
