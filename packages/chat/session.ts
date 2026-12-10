import { useChat } from '@ai-sdk/react'
import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import {
  awaitsUser,
  mergeMessages,
  messagesFromPartRows,
  textFromMessage,
} from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { ApiClient } from '@tamery/api-contract/client'
import { omit } from '@tamery/shared/utils'
import { eq, useLiveSuspenseQuery } from '@tanstack/react-db'
import { isToolUIPart, lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { useEffect, useEffectEvent, useState } from 'react'
import { useSubscription } from 'seitu/react'

import type { createToolCallClaims, ToolCallClaims } from './claims'
import { getPendingCalls, isTurnStopped } from './pending-calls'
import type { ChatToolPart } from './tool-part'
import type { ChatToolRuns } from './tool-runs'
import type { ChatCollections } from './transcript-query'
import { transcriptQuery } from './transcript-query'

const RESUME_RETRY_MS = 20_000

export const userMessage = (text: string): AppUIMessage => ({
  id: SecureRandom.uuidV7Unsafe(),
  parts: [{ text, type: 'text' }],
  role: 'user',
})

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

export const createChatSession = <R>({
  autoApprove,
  capture,
  claims,
  getInstance,
  heldToolCallsStore,
  runtime,
  toolRuns,
}: {
  autoApprove: (input: {
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    input: ChatTools['execute']['input']
    toolCallId: string
    transcript: AppUIMessage[]
  }) => Effect.Effect<void, unknown, R | ApiClient>
  capture: (event: string, properties?: Record<string, unknown>) => void
  claims: ToolCallClaims
  getInstance: (data: {
    chatId: string
    connectionResourceId: string
  }) => Chat<AppUIMessage>
  heldToolCallsStore: ReturnType<
    typeof createToolCallClaims
  >['heldToolCallsStore']
  runtime: {
    runPromise: <A, E>(effect: Effect.Effect<A, E, R | ApiClient>) => Promise<A>
  }
  toolRuns: ChatToolRuns<R>
}) => {
  const usePendingCalls = ({
    chat,
    connectionResourceId,
    isStopped,
    status,
    transcript,
  }: {
    chat: Chat<AppUIMessage>
    connectionResourceId: string
    isStopped: boolean
    status: string
    transcript: AppUIMessage[]
  }) => {
    const held = useSubscription(heldToolCallsStore)
    const { orphaned, unreachable } = getPendingCalls({
      held,
      isDecided: claims.isDecided,
      isStopped,
      status,
      transcript,
    })

    const resume = (parts: ChatToolPart[], retry = false) => {
      for (const part of parts) {
        void runtime.runPromise(
          toolRuns.resume({
            chat,
            connectionResourceId,
            part,
            retry,
            transcript,
          })
        )
      }
    }
    const resumeOrphaned = useEffectEvent(() => resume(orphaned))
    const orphanedIds = orphaned.map((part) => part.toolCallId).join(',')
    // WARN(race): Retries until the window holding a read's claim is gone; a live window renews its claim, so a read never runs twice, and any other call is held at once.
    useEffect(() => {
      if (!orphanedIds) {
        return
      }
      resumeOrphaned()
      const timer = setInterval(resumeOrphaned, RESUME_RETRY_MS)
      return () => clearInterval(timer)
    }, [orphanedIds])

    return {
      held,
      reasons: [
        ...new Set(unreachable.flatMap((part) => held[part.toolCallId] ?? [])),
      ],
      retry: () => {
        capture('ai_chat_unreachable_retried', { calls: unreachable.length })
        claims.release(unreachable.map((part) => part.toolCallId))
        resume(unreachable, true)
      },
    }
  }

  const useChatCore = ({
    chatId,
    collections,
    connectionResourceId,
  }: {
    chatId: string
    collections: ChatCollections
    connectionResourceId: string
  }) => {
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
    const instance = getInstance({ chatId, connectionResourceId })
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

    const isHalted = useSubscription(toolRuns.stoppedStore, {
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

    // WARN(contract): The live copy wins over the synced one, so a resumed turn drops the stop its user message still carries.
    const proceed = () => {
      toolRuns.proceed(chatId)
      return displayMessages.map((message) =>
        message === lastAsked
          ? {
              ...message,
              metadata: omit(message.metadata ?? {}, ['stopped']),
            }
          : message
      )
    }

    const halt = () => {
      toolRuns.stop(chatId)
      return Promise.allSettled([
        runtime.runPromise(
          Effect.andThen(ApiClient, (api) => api.AbortChatStream({ chatId }))
        ),
        stop(),
      ])
    }

    useEffect(() => {
      if (awaitedId === null) {
        return
      }
      void resumeStream().then(
        () => instance.status === 'ready' && setUnansweredId(awaitedId)
      )
    }, [awaitedId, instance, resumeStream])

    return {
      chat,
      chatHistory,
      clearError,
      decide: {
        answer: (data: {
          output: ChatTools['ask_user']['output']
          toolCallId: string
        }) =>
          runtime.runPromise(
            toolRuns.reply({ ...data, chat: instance, transcript: proceed() })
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
            toolRuns.write({
              approved,
              byUser: true,
              chat: instance,
              connectionResourceId,
              input,
              toolCallId,
              transcript: proceed(),
            })
          ),
      },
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
      lastMessage,
      messages,
      pausedBy: pausedBy({ isStopped, lastMessage, status }),
      pendingCalls,
      proceed,
      replace: setReplacedIds,
      resume: () => {
        capture('ai_chat_continued')
        void sendMessage(userMessage('Continue'))
      },
      retry: () => {
        const isContinuation = lastAssistantMessageIsCompleteWithToolCalls({
          messages,
        })
        capture('ai_chat_retried', { continuation: isContinuation })
        // WARN(contract): Regenerating a turn whose steps already ran (an `execute` included) would run them again.
        if (isContinuation) {
          toolRuns.proceed(chatId)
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
      seed: (seeded: AppUIMessage[]) => {
        instance.messages = seeded
      },
      sendMessage,
      status,
      stop: () => {
        capture('ai_chat_stopped')
        void halt()
      },
      title:
        chat?.title || (firstMessage ? textFromMessage(firstMessage) : null),
    }
  }

  return { useChatCore, usePendingCalls }
}
