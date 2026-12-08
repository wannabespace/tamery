import { useChat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import {
  mergeMessages,
  messagesFromPartRows,
  textFromMessage,
} from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { omit } from '@tamery/shared/utils'
import { eq, useLiveSuspenseQuery } from '@tanstack/react-db'
import type { FileUIPart } from 'ai'
import { isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { useEffect, useRef, useState } from 'react'
import { useSubscription } from 'seitu/react'

import { posthog } from '~/core/analytics/posthog'
import { rpc } from '~/core/api/rpc'
import { useCollections } from '~/core/collections'
import { runtime } from '~/core/runtime/runtime'

import { autoApprove } from '../approval/auto-approval'
import { getStatement } from '../composer/sql-run'
import { getKeptParts, withoutRepicked } from '../mentions/mention-label'
import type { PromptMention } from '../mentions/prompt-mentions'
import type { QueuedMessage } from '../stores'
import { chatQueueStore, setSkippedRun, skippedRunsStore } from '../stores'
import { awaitsUser } from '../tools/chat-tool-types'
import { chatToolRuns, stoppedChatsStore } from '../tools/chat-tools'
import { mcpToolRuns } from '../tools/mcp-tool-runs'
import { getChatInstance } from './chat-instance'
import { deliverMessage } from './deliver'
import { mentionPart } from './message-parts'
import { isTurnStopped } from './pending-calls'
import { transcriptQuery } from './transcript-query'
import { usePendingCalls } from './use-pending-calls'

const isAnswering = (
  message: AppUIMessage | undefined,
  live: AppUIMessage[],
  isStopped: boolean,
  held: Record<string, unknown>
) =>
  message?.role === 'assistant' &&
  message.id === live.at(-1)?.id &&
  !isStopped &&
  message.parts.some(
    (part) =>
      isToolUIPart(part) &&
      (part.state === 'input-streaming' ||
        (part.state === 'input-available' &&
          !awaitsUser(part) &&
          !held[part.toolCallId]))
  )

const getAwaitedId = ({
  isStopped,
  lastMessage,
  status,
  unansweredId,
}: {
  isStopped: boolean
  lastMessage: AppUIMessage | undefined
  status: string
  unansweredId: string | null
}) =>
  status === 'ready' &&
  !isStopped &&
  lastMessage?.role === 'user' &&
  lastMessage.id !== unansweredId
    ? lastMessage.id
    : null

const pausedBy = ({
  isStopped,
  lastMessage,
  status,
}: {
  isStopped: boolean
  lastMessage: AppUIMessage | undefined
  status: string
}): 'limit' | 'user' | null => {
  if (status !== 'ready' || !lastMessage) {
    return null
  }
  if (lastMessage.role === 'assistant' && lastMessage.metadata?.capped) {
    return 'limit'
  }
  return isStopped ? 'user' : null
}

export const useChatSession = ({
  chatId,
  connectionResourceId,
}: {
  chatId: string
  connectionResourceId: string
}) => {
  const collections = useCollections()
  const { data: chatHistory } = useLiveSuspenseQuery({
    query: (q) =>
      q
        .from({ chats: collections.chatsCollection })
        .where(({ chats }) =>
          eq(chats.connectionResourceId, connectionResourceId)
        )
        .orderBy(({ chats }) => chats.createdAt, 'desc'),
  })
  const { data: transcriptRows } = useLiveSuspenseQuery({
    query: transcriptQuery(collections, chatId),
  })

  const chat = chatHistory.find((row) => row.id === chatId)
  const instance = getChatInstance({ chatId, connectionResourceId })
  const {
    clearError,
    error,
    messages,
    regenerate,
    resumeStream,
    sendMessage,
    status,
    stop,
  } = useChat({ chat: instance, throttle: 50 })
  const isStreaming = status === 'submitted' || status === 'streaming'
  const transcript = mergeMessages(
    messagesFromPartRows(transcriptRows),
    messages
  )
  const [replacedIds, setReplacedIds] = useState<string[]>([])
  if (
    replacedIds.length > 0 &&
    !transcript.some(({ id }) => replacedIds.includes(id))
  ) {
    setReplacedIds([])
  }
  const displayMessages = transcript.filter(
    ({ id }) => !replacedIds.includes(id)
  )
  const lastMessage = displayMessages.at(-1)
  const firstMessage = displayMessages.at(0)
  const lastAsked = displayMessages.findLast(
    (message) => message.role === 'user'
  )

  const isHalted = useSubscription(stoppedChatsStore, {
    selector: (chats) => !!chats[chatId],
  })
  const isStopped = isTurnStopped(displayMessages, isHalted)
  // WARN(contract): `attachStream` yields nothing for a turn it will not run (stopped, taken by an agent, no payer), so that question is no longer awaited.
  const [unansweredId, setUnansweredId] = useState<string | null>(null)
  const awaitedId = chat
    ? getAwaitedId({ isStopped, lastMessage, status, unansweredId })
    : null
  // WARN(race): Nothing streams between answering a step's tool calls and the SDK sending them back; the queue would send mid-turn.
  const isContinuing =
    !isStopped && lastAssistantMessageIsCompleteWithToolCalls({ messages })
  const pendingCalls = usePendingCalls({
    chat: instance,
    connectionResourceId,
    isStopped,
    status,
    transcript: displayMessages,
  })
  const isWorking =
    isStreaming ||
    awaitedId !== null ||
    isContinuing ||
    isAnswering(lastMessage, messages, isStopped, pendingCalls.held)
  const isWaitingOnUser =
    lastMessage?.role === 'assistant' &&
    !isStopped &&
    lastMessage.parts.some(awaitsUser)
  const queueStore = chatQueueStore(chatId)
  const queue = useSubscription(queueStore)

  // WARN(contract): The live copy wins over the synced one, so a resumed turn drops the stop its user message still carries.
  const resume = () => {
    chatToolRuns.proceed(chatId)
    return displayMessages.map((message) =>
      message === lastAsked
        ? { ...message, metadata: omit(message.metadata ?? {}, ['stopped']) }
        : message
    )
  }

  const halt = () => {
    chatToolRuns.stop(chatId)
    return Promise.allSettled([rpc.AbortChatStream.call({ chatId }), stop()])
  }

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

  useEffect(() => {
    if (awaitedId === null) {
      return
    }
    void resumeStream().then(
      () => instance.status === 'ready' && setUnansweredId(awaitedId)
    )
  }, [awaitedId, instance, resumeStream])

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
      answer: (data: {
        output: ChatTools['ask_user']['output']
        toolCallId: string
      }) =>
        runtime.runPromise(
          chatToolRuns.reply({
            ...data,
            chat: instance,
            transcript: resume(),
          })
        ),
      auto: (data: {
        input: ChatTools['execute']['input']
        toolCallId: string
      }) =>
        runtime.runPromise(
          autoApprove({
            ...data,
            chat: instance,
            connectionResourceId,
            transcript: displayMessages,
          })
        ),
      write: ({
        approved,
        input,
        toolCallId,
      }: {
        approved: boolean
        input: ChatTools['execute']['input']
        toolCallId: string
      }) =>
        runtime.runPromise(
          chatToolRuns.write({
            approved,
            byUser: true,
            chat: instance,
            connectionResourceId,
            input,
            toolCallId,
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
      setReplacedIds(displayMessages.slice(index + 1).map(({ id }) => id))
      const kept = getKeptParts(original.parts, text)
      const added = await runtime.runPromise(
        Effect.forEach(mentions, mentionPart, { concurrency: 'unbounded' })
      )
      // WARN(engine): `sendMessage` finds `messageId` only among live turns, and a chat reopened from the collections holds none.
      if (!instance.messages.some(({ id }) => id === messageId)) {
        instance.messages = displayMessages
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
    pausedBy: pausedBy({ isStopped, lastMessage, status }),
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
