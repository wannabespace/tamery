import type { AppUIMessage } from '@tamery/ai/message'
import { getCompactAt, MIN_COMPACT_AT } from '@tamery/ai/models/settings'
import { Button } from '@tamery/ui/components/button'
import {
  Field,
  FieldDescription,
  FieldLabel,
} from '@tamery/ui/components/field'
import { InputGroupButton } from '@tamery/ui/components/input-group'
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@tamery/ui/components/popover'
import { Progress } from '@tamery/ui/components/progress'
import { Spinner } from '@tamery/ui/components/spinner'
import { eq, useLiveQuery } from '@tanstack/react-db'

import { useCollections } from '~/core/collections'
import { CompactAtField } from '~/core/settings/compact-at-field'
import { authClient } from '~/lib/auth'
import { posthog } from '~/lib/posthog'

import { chatActions } from '../list/chat-actions'
import { ChatCost } from './chat-cost'
import { ContextRing } from './context-ring'

export const reportCompacted = (
  compacted: boolean,
  from: 'command' | 'meter'
) => {
  if (compacted) {
    posthog.capture('ai_chat_compacted', { from })
  }
  return compacted ? 'Chat compacted' : 'Nothing to compact yet'
}

const formatTokens = (tokens: number) =>
  tokens >= 1_000_000
    ? `${(tokens / 1_000_000).toFixed(1)}M`
    : `${Math.round(tokens / 1000)}K`

export const ContextMeter = ({
  chatId,
  isCompacting,
  isWorking,
  messages,
  onCompact,
}: {
  chatId: string
  isCompacting: boolean
  isWorking: boolean
  messages: AppUIMessage[]
  onCompact: () => void
}) => {
  const { chatsCollection } = useCollections()
  const { data: chat } = useLiveQuery(
    (q) =>
      q
        .from({ row: chatsCollection })
        .where(({ row }) => eq(row.id, chatId))
        .findOne(),
    [chatId]
  )
  const userCompactAt = authClient.useSession().data?.user.chatCompactAt ?? null
  const compactAt = chat?.compactAt ?? null
  const answer = messages.findLast(
    (message) => message.role === 'assistant' && message.metadata?.contextWindow
  )
  const { context = 0, contextWindow } = answer?.metadata ?? {}
  const limit = contextWindow && getCompactAt(contextWindow, null)
  const threshold =
    contextWindow && getCompactAt(contextWindow, compactAt ?? userCompactAt)
  const share = threshold ? Math.min(context / threshold, 1) : 0
  const fallback = contextWindow && getCompactAt(contextWindow, userCompactAt)

  return (
    <Popover>
      <PopoverTrigger
        render={
          <InputGroupButton
            size="icon-round"
            variant="ghost-muted"
            aria-label={`Context ${Math.round(share * 100)}% of the way to compacting`}
          />
        }
      >
        <ContextRing isCompacting={isCompacting} share={share} />
      </PopoverTrigger>
      <PopoverContent side="top" align="end">
        <div className="flex flex-col gap-3 text-sm">
          {contextWindow && threshold && (
            <div className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between">
                <span className="font-medium">Context</span>
                <span className="text-muted-foreground text-xs tabular-nums">
                  {formatTokens(context)} of {formatTokens(threshold)}
                </span>
              </div>
              <Progress value={share * 100} />
              <p className="text-muted-foreground text-xs">
                {`At ${formatTokens(threshold)} of the model’s ${formatTokens(contextWindow)}, earlier messages are summarized before your next one.`}
              </p>
            </div>
          )}
          <Field>
            <FieldLabel>Compact at</FieldLabel>
            <CompactAtField
              context={contextWindow}
              max={limit}
              defaultValue={compactAt}
              placeholder={
                fallback ? `Default, ${formatTokens(fallback)}` : 'Default'
              }
              onCommit={(value) =>
                value !== compactAt && chatActions.setCompactAt(chatId, value)
              }
            />
            <FieldDescription>
              Tokens, from {formatTokens(MIN_COMPACT_AT)} up to{' '}
              {limit ? formatTokens(limit) : '80% of the model’s window'}. Type
              60k or 60%. Empty follows your default.
            </FieldDescription>
          </Field>
          <ChatCost chatId={chatId} />
          <Button
            variant="outline"
            size="sm"
            disabled={isWorking || isCompacting}
            onClick={onCompact}
          >
            {isCompacting && <Spinner />}
            Compact now
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  )
}
