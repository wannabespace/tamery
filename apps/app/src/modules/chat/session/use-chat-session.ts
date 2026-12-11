import type { ChatTools } from '@tamery/ai/tools'
import type { LocalChange } from '@tamery/chat/local-changes'
import type { FileUIPart } from 'ai'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { useEffect, useRef } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { useCollections } from '~/core/collections'
import { runtime } from '~/core/runtime/runtime'

import { getStatement } from '../composer/sql-run'
import { limitWaitsValue } from '../limits/waits'
import { getKeptParts, withoutRepicked } from '../mentions/mention-label'
import type { PromptMention } from '../mentions/prompt-mentions'
import type { QueuedMessage } from '../stores'
import { chatQueueStore, setSkippedRun, skippedRunsStore } from '../stores'
import { mcpToolRuns } from '../tools/mcp-tool-runs'
import type { WaitingCall } from '../tools/waiting-calls'
import { localChanges, useChatCore } from './chat-client'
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
    halt,
    instance,
    isStopped,
    isStreaming,
    isWaitingOnUser,
    isWorking,
    pausedBy,
    pendingCalls,
    proceed,
    replace,
    resume,
    retry,
    seed,
    sendMessage,
    status,
    stop,
    title,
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
  const limitWait =
    useSubscription(limitWaitsValue, { selector: (waits) => waits[chatId] }) ??
    null

  const [next] = queue
  // WARN(race): Mentions are described before the status turns busy, so the next render would send a second queued message.
  const isFlushing = useRef(false)
  useEffect(() => {
    if (
      !(isWorking || isWaitingOnUser || isStopped || limitWait) &&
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
      file: (data: { approved: boolean; change: LocalChange }) =>
        runtime.runPromise(
          localChanges.decide({
            ...data,
            chat: instance,
            connectionResourceId,
            transcript: proceed(),
          })
        ),
      fileAuto: (change: LocalChange) =>
        runtime.runPromise(
          localChanges.autoApprove({
            change,
            chat: instance,
            connectionResourceId,
            transcript: instance.messages,
          })
        ),
      mcp: (data: { approved: boolean; call: WaitingCall }) =>
        runtime.runPromise(
          mcpToolRuns.decide({
            ...data,
            chat: instance,
            transcript: proceed(),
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
    limitWait,
    pausedBy,
    pendingCalls,
    isReady: status === 'ready',
    isStreaming,
    isWorking,
    messages: displayMessages,
    queue,
    removeQueued,
    resume,
    retry,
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
    stop,
    title,
  }
}

export type ChatSession = ReturnType<typeof useChatSession>
