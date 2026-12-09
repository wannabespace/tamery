import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { omit } from '@tamery/shared/utils'
import type { FileUIPart } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { useEffect, useRef } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { useCollections } from '~/core/collections'
import { runtime } from '~/core/runtime/runtime'

import { getStatement } from '../composer/sql-run'
import { getKeptParts, withoutRepicked } from '../mentions/mention-label'
import type { PromptMention } from '../mentions/prompt-mentions'
import type { QueuedMessage } from '../stores'
import { chatQueueStore, setSkippedRun, skippedRunsStore } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { mcpToolRuns } from '../tools/mcp-tool-runs'
import { useChatCore } from './chat-core'
import { deliverMessage } from './deliver'
import { mentionPart } from './message-parts'

export const useChatSession = ({
  chatId,
  connectionResourceId,
}: {
  chatId: string
  connectionResourceId: string
}) => {
  const queueStore = chatQueueStore(chatId)
  const collections = useCollections()
  const {
    chat,
    chatHistory,
    clearError,
    decide: coreDecide,
    displayMessages,
    error,
    firstMessage,
    halt,
    instance,
    isStopped,
    isStreaming,
    isWaitingOnUser,
    isWorking,
    lastAsked,
    messages,
    pausedBy,
    pendingCalls,
    regenerate,
    replace,
    resume,
    seed,
    sendMessage,
    status,
  } = useChatCore({ chatId, collections, connectionResourceId })

  const deliver = (message: Omit<QueuedMessage, 'id'>) =>
    runtime.runPromise(
      deliverMessage(
        { chatId, connectionResourceId, send: sendMessage },
        message
      )
    )

  const enqueue = (message: Omit<QueuedMessage, 'id'>) =>
    queueStore.set((current) => [
      ...current,
      { ...message, id: SecureRandom.uuidV7Unsafe() },
    ])

  const sendNow = async (message: Omit<QueuedMessage, 'id'>) => {
    if (isWorking) {
      await halt()
    }
    await deliver(message)
  }

  const removeQueued = (id: string) => {
    const removed = queueStore.get().find((item) => item.id === id)
    queueStore.set((current) => current.filter((item) => item !== removed))
    if (removed?.skipped) {
      setSkippedRun(removed.skipped.toolCallId, null)
    }
    return removed ?? null
  }

  const queue = useSubscription(queueStore)

  const [next] = queue
  // WARN(race): Mentions are described before the status turns busy, so the next render would send a second queued message.
  const isFlushing = useRef(false)
  useEffect(() => {
    if (
      !(isWorking || isWaitingOnUser || isStopped) &&
      next &&
      !isFlushing.current
    ) {
      isFlushing.current = true
      queueStore.set((current) => current.filter(({ id }) => id !== next.id))
      void deliver(next).finally(() => {
        isFlushing.current = false
      })
    }
  })

  return {
    chatHistory: chatHistory.filter((row) => !row.parentChatId),
    chatId,
    compactPercent: chat?.compactPercent ?? null,
    compaction: chat?.compaction ?? null,
    decide: {
      ...coreDecide,
      mcp: (data: {
        approved: boolean
        call: { input: unknown; toolCallId: string; toolName: string }
      }) =>
        runtime.runPromise(
          mcpToolRuns.decide({
            ...data,
            chat: instance,
            transcript: resume(),
          })
        ),
    },
    edit: async (
      messageId: string,
      text: string,
      mentions: PromptMention[]
    ) => {
      const index = displayMessages.findIndex(({ id }) => id === messageId)
      const original = displayMessages[index]
      if (!original) {
        return
      }
      posthog.capture('ai_chat_message_edited')
      replace(displayMessages.slice(index + 1).map(({ id }) => id))
      const kept = getKeptParts(original.parts, text)
      const added = await runtime.runPromise(
        Effect.forEach(mentions, mentionPart, { concurrency: 'unbounded' })
      )
      // WARN(engine): `sendMessage` finds `messageId` only among live turns, and a chat reopened from the collections holds none.
      if (!instance.messages.some(({ id }) => id === messageId)) {
        seed(displayMessages)
      }
      await sendMessage({
        messageId,
        parts: [
          { text, type: 'text' },
          ...withoutRepicked(kept, added),
          ...added,
        ],
        role: 'user',
      })
    },
    clearError,
    error,
    pausedBy,
    pendingCalls,
    isReady: status === 'ready',
    isStreaming,
    isWorking,
    messages: displayMessages,
    queue,
    removeQueued,
    resume: () => {
      posthog.capture('ai_chat_continued')
      void sendMessage({
        id: SecureRandom.uuidV7Unsafe(),
        parts: [{ text: 'Continue', type: 'text' }],
        role: 'user',
      })
    },
    retry: () => {
      const isContinuation = lastAssistantMessageIsCompleteWithToolCalls({
        messages,
      })
      posthog.capture('ai_chat_retried', { continuation: isContinuation })
      // WARN(contract): Regenerating a turn whose steps already ran (an `execute` included) would run them again.
      if (isContinuation) {
        chatToolRuns.proceed(chatId)
        void sendMessage()
        return
      }
      if (messages.length > 0) {
        void regenerate()
        return
      }
      if (lastAsked) {
        void sendMessage({
          ...lastAsked,
          metadata: omit(lastAsked.metadata ?? {}, ['stopped']),
        })
      }
    },
    send: async (
      text: string,
      mentions: PromptMention[],
      files: FileUIPart[] = [],
      now = false
    ) => {
      posthog.capture('ai_chat_message_sent', {
        attachments: files.length,
        sql: !!getStatement(text),
        chat_mentions: mentions.filter(({ kind }) => kind === 'chat').length,
        interrupted: isWorking && now,
        queued: isWorking && !now,
        connection_mentions: mentions.filter(
          ({ kind }) => kind === 'connection'
        ).length,
        skill_mentions: mentions.filter(({ kind }) => kind === 'skill').length,
        table_mentions: mentions.filter(({ kind }) => kind === 'table').length,
      })
      if (isWorking && !now) {
        enqueue({ files, mentions, text })
        return
      }
      await sendNow({ files, mentions, text })
    },
    sendQueued: async (id: string) => {
      const queued = removeQueued(id)
      if (!queued) {
        return
      }
      posthog.capture('ai_chat_queued_sent_now', { interrupted: isWorking })
      await sendNow(queued)
    },
    runSkipped: (
      { statement, ...target }: ChatTools['execute']['input'],
      toolCallId: string
    ) => {
      if (skippedRunsStore.get()[toolCallId]) {
        return
      }
      posthog.capture('ai_chat_skipped_change_run', {
        queued: isWorking || isWaitingOnUser,
      })
      const message = {
        files: [],
        mentions: [],
        skipped: { target, toolCallId },
        text: `!${statement}`,
      }
      if (isWorking || isWaitingOnUser) {
        setSkippedRun(toolCallId, 'queued')
        enqueue(message)
        return
      }
      void deliver(message)
    },
    stop: () => {
      posthog.capture('ai_chat_stopped')
      void halt()
    },
    title: chat?.title || (firstMessage ? textFromMessage(firstMessage) : null),
  }
}

export type ChatSession = ReturnType<typeof useChatSession>
