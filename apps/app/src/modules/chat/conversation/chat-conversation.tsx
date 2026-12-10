import {
  ArrowUp02Icon,
  Cancel01Icon,
  Clock01Icon,
} from '@hugeicons/core-free-icons'
import { HugeiconsIcon } from '@hugeicons/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import { plural } from '@tamery/shared/utils'
import { IconButton } from '@tamery/ui/components/custom/icon-button'
import {
  Item,
  ItemActions,
  ItemContent,
  ItemGroup,
  ItemMedia,
} from '@tamery/ui/components/item'
import { cn } from '@tamery/ui/utils/cn'
import { copy } from '@tamery/ui/utils/copy'
import { useMutation } from '@tanstack/react-query'
import { motion, useAnimate, useReducedMotion } from 'motion/react'
import type { ReactNode } from 'react'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { trackMutation } from '~/core/api/query-client'
import { rpc } from '~/core/api/rpc'

import { CHAT_COLUMN } from '../chat-column'
import {
  CHAT_EMPTY_LAYOUT,
  CHAT_LAYOUT,
  ChatIntroHeading,
} from '../composer-stand-in'
import { ChatInput } from '../composer/chat-input'
import { sqlRuns } from '../composer/sql-run'
import type { ChatCommand } from '../mentions/slash-commands'
import { ChatMessages } from '../messages/chat-messages'
import type { ChatSession } from '../session/use-chat-session'
import { modelPickerOpenStore } from '../stores'
import { ChatAccessGate } from './chat-blocked'
import { ChatError } from './chat-error'
import { ChatPaused } from './chat-paused'
import { ChatStarters } from './chat-starters'
import { ChatUnreachable } from './chat-unreachable'
import { ContextMeter } from './context-meter'

const COMPOSER_TRANSITION = { duration: 0.3, ease: [0.32, 0.72, 0, 1] } as const

const CONTINUE = 'Continue'

const getRecalledPrompt = (messages: AppUIMessage[]) => {
  const message = messages.findLast(
    (candidate) =>
      candidate.role === 'user' &&
      !candidate.parts.some(({ type }) => type === 'data-sender') &&
      textFromMessage(candidate) !== CONTINUE
  )
  const [run] = message ? sqlRuns(message) : []
  return run ? `!${run.statement}` : message && textFromMessage(message)
}

export const ChatConversation = ({
  beforeInput,
  canInterrupt = true,
  canReply = true,
  isActive,
  onNewChat,
  session,
}: {
  beforeInput?: ReactNode
  canInterrupt?: boolean
  canReply?: boolean
  isActive: boolean
  onNewChat: () => void
  session: ChatSession
}) => {
  const lastAnswer = session.messages.findLast(
    (message) => message.role === 'assistant'
  )
  const hasAsked = session.messages.some((message) => message.role === 'user')
  const reduceMotion = useReducedMotion()
  const [composerScope, animateComposer] = useAnimate<HTMLDivElement>()
  const refuse = () => {
    if (!reduceMotion) {
      void animateComposer(
        composerScope.current,
        { x: [0, -6, 6, -3, 0] },
        { duration: 0.3 }
      )
    }
  }
  const compact = useMutation(
    trackMutation(
      'ai_chat_compacted',
      (from, compacted) => ({ compacted, from }),
      {
        mutationFn: (_from: 'command' | 'meter') =>
          rpc.CompactChat.call({ chatId: session.chatId }),
        onSuccess: (compacted) =>
          toast.success(
            compacted ? 'Chat compacted' : 'Nothing to compact yet'
          ),
      }
    )
  )
  const commands: Record<ChatCommand, () => void> = {
    compact: () => {
      if (session.isWorking || compact.isPending) {
        refuse()
      } else {
        compact.mutate('command')
      }
    },
    copy: () => {
      if (lastAnswer) {
        void copy(textFromMessage(lastAnswer), 'Copied')
      } else {
        refuse()
      }
    },
    model: () => modelPickerOpenStore(session.chatId).set(true),
    new: onNewChat,
    retry: () => {
      if (session.isWorking || !hasAsked) {
        refuse()
      } else {
        session.retry()
      }
    },
  }

  const isEmpty = session.messages.length === 0

  return (
    <div
      data-slot="chat-conversation"
      className={cn(CHAT_LAYOUT, isEmpty && CHAT_EMPTY_LAYOUT)}
    >
      {isEmpty ? (
        <ChatIntroHeading />
      ) : (
        <ChatMessages
          compactedThroughId={session.compaction?.throughMessageId}
          decide={session.isReady ? session.decide : undefined}
          isPending={session.isStreaming}
          isWorking={session.isWorking}
          messages={session.messages}
          onEdit={
            canReply
              ? (messageId, text, mentions) => {
                  void session.edit(messageId, text, mentions)
                }
              : undefined
          }
          onRegenerate={
            canReply && !session.isWorking ? () => session.retry() : undefined
          }
          runSkipped={session.runSkipped}
        />
      )}
      <div className={cn(CHAT_COLUMN, 'relative flex shrink-0 flex-col')}>
        {canReply && (
          <>
            {session.error && (
              <ChatError
                chatId={session.chatId}
                error={session.error}
                onClear={() => session.clearError()}
                onRetry={() => session.retry()}
              />
            )}
            {compact.error && (
              <ChatError
                chatId={session.chatId}
                error={compact.error}
                onClear={() => compact.reset()}
                onRetry={() => compact.mutate(compact.variables ?? 'command')}
              />
            )}
            {session.pausedBy && (
              <ChatPaused
                by={session.pausedBy}
                onContinue={() => session.resume()}
              />
            )}
          </>
        )}
        <ChatUnreachable
          calls={session.pendingCalls}
          onContinue={() => session.resume()}
        />
        {beforeInput}
        {session.queue.length > 0 && (
          <ItemGroup className="mx-3 mt-2 w-auto">
            {session.queue.map((queued) => (
              <Item key={queued.id} variant="muted" size="2xs">
                <ItemMedia variant="icon">
                  <HugeiconsIcon
                    icon={Clock01Icon}
                    strokeWidth={2}
                    className="text-muted-foreground size-3.5"
                  />
                </ItemMedia>
                <ItemContent>
                  <span data-mask className="text-muted-foreground truncate">
                    {queued.text || plural(queued.files.length, 'file')}
                  </span>
                </ItemContent>
                <ItemActions>
                  {canInterrupt && (
                    <IconButton
                      variant="ghost-muted"
                      size="icon-xs"
                      icon={ArrowUp02Icon}
                      label="Send now"
                      onClick={() => {
                        void session.sendQueued(queued.id)
                      }}
                    />
                  )}
                  <IconButton
                    variant="ghost-muted"
                    size="icon-xs"
                    icon={Cancel01Icon}
                    label="Remove from queue"
                    onClick={() => {
                      posthog.capture('ai_chat_queued_removed')
                      session.removeQueued(queued.id)
                    }}
                  />
                </ItemActions>
              </Item>
            ))}
          </ItemGroup>
        )}
        {canReply ? (
          <ChatAccessGate
            isActive={isActive}
            isWorking={session.isWorking}
            onUnblock={() => session.clearError()}
          >
            {/* WARN(engine): One element in both layouts, or the composer loses its draft and focus while it glides. */}
            <motion.div layout="position" transition={COMPOSER_TRANSITION}>
              <div ref={composerScope}>
                <ChatInput
                  key={session.chatId}
                  canInterrupt={canInterrupt}
                  chatId={session.chatId}
                  isActive={isActive}
                  isWorking={session.isWorking}
                  lastPrompt={getRecalledPrompt(session.messages)}
                  suggestion={
                    session.messages.at(-1) === lastAnswer
                      ? lastAnswer?.metadata?.suggestion
                      : undefined
                  }
                  meter={
                    <ContextMeter
                      chatId={session.chatId}
                      compactPercent={session.compactPercent}
                      isCompacting={compact.isPending}
                      isWorking={session.isWorking}
                      messages={session.messages}
                      onCompact={() => compact.mutate('meter')}
                    />
                  }
                  onCommand={(command) => {
                    posthog.capture('ai_chat_command', { command })
                    commands[command]()
                  }}
                  onSend={(text, mentions, files, now) => {
                    void session.send(text, mentions, files, now)
                  }}
                  onStop={() => session.stop()}
                />
              </div>
            </motion.div>
            {isEmpty && (
              <ChatStarters
                hasChats={session.chatHistory.length > 0}
                onStart={(prompt) => {
                  void session.send(prompt, [])
                }}
              />
            )}
          </ChatAccessGate>
        ) : (
          <p className="text-muted-foreground shrink-0 px-3 py-2 text-xs">
            This subagent reports to the chat that started it.
          </p>
        )}
      </div>
    </div>
  )
}
