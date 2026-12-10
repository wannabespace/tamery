import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages } from '@tamery/ai/message'

import { retryTurn } from './retry-turn'
import { getStoredMessages } from './stored-messages'
import type { ChatCollections } from './transcript-query'

export interface LimitWait {
  askedId: string
  connectionResourceId: string
  isAccepted: boolean
  providerId: string
  resetsAt: number | null
  resumeAt: number
}

type Waits = Record<string, LimitWait>

interface LimitHost {
  capture: (event: string, properties?: Record<string, unknown>) => void
  waits: {
    get: () => Waits
    set: (update: (waits: Waits) => Waits) => unknown
  }
}

const RETRY_MS = 30 * 60_000
const RESET_SLACK_MS = 30_000

export const getAskedId = (messages: AppUIMessage[]) =>
  messages.findLast(({ role }) => role === 'user')?.id ?? null

export const createLimitWaits = ({ capture, waits }: LimitHost) => {
  const waitForLimit = (
    chatId: string,
    {
      kind,
      resetsAt: reset,
      ...wait
    }: Omit<LimitWait, 'isAccepted' | 'resumeAt'> & { kind: string }
  ) => {
    const now = Date.now()
    const resetsAt = reset !== null && reset > now ? reset : null
    capture('ai_chat_limit_waited', { kind, reset_known: !!resetsAt })
    waits.set((all) => ({
      ...all,
      [chatId]: {
        ...wait,
        isAccepted: false,
        resetsAt,
        resumeAt: resetsAt ? resetsAt + RESET_SLACK_MS : now + RETRY_MS,
      },
    }))
  }

  return {
    acceptWait: (chatId: string) => {
      waits.set(({ [chatId]: wait, ...others }) =>
        wait ? { ...others, [chatId]: { ...wait, isAccepted: true } } : others
      )
    },
    getDue: () =>
      Object.entries(waits.get()).flatMap(([chatId, { resumeAt }]) =>
        resumeAt <= Date.now() ? [chatId] : []
      ),
    stopWaiting: (chatId: string) => {
      waits.set(({ [chatId]: _, ...others }) => others)
    },
    waitForLimit,
    waitIfLimited: (
      chat: { chatId: string; connectionResourceId: string },
      {
        isError,
        message,
        messages,
      }: { isError: boolean; message: AppUIMessage; messages: AppUIMessage[] }
    ) => {
      const askedId = getAskedId(messages)
      const limited = message.metadata?.failedProviders?.find(
        ({ kind, status }) => kind !== 'agent' && status === 'limited'
      )
      if (isError && askedId && limited) {
        waitForLimit(chat.chatId, {
          askedId,
          connectionResourceId: chat.connectionResourceId,
          kind: limited.kind,
          providerId: limited.id,
          resetsAt: null,
        })
      }
    },
  }
}

export const createLimitResume =
  ({
    capture,
    getChat,
    getCollections,
    proceed,
    waits,
  }: LimitHost & {
    getChat: (data: {
      chatId: string
      connectionResourceId: string
    }) => Chat<AppUIMessage>
    getCollections: () => ChatCollections
    proceed: (chatId: string) => void
  }) =>
  async (chatId: string) => {
    const wait = waits.get()[chatId]
    if (!wait || wait.resumeAt > Date.now()) {
      return
    }
    const collections = getCollections()
    await Promise.all([
      collections.chatsCollection.stateWhenReady(),
      collections.chatsMessagesCollection.stateWhenReady(),
      collections.chatsMessagesPartsCollection.stateWhenReady(),
    ])
    waits.set(({ [chatId]: _, ...others }) => others)
    if (!collections.chatsCollection.has(chatId)) {
      return
    }
    const chat = getChat({
      chatId,
      connectionResourceId: wait.connectionResourceId,
    })
    const transcript = mergeMessages(
      getStoredMessages(collections, chatId),
      chat.messages
    )
    // WARN(race): Another device may have gone on meanwhile; only the question that hit the limit is sent on.
    if (getAskedId(transcript) !== wait.askedId) {
      return
    }
    capture('ai_chat_limit_resumed')
    await retryTurn({
      chat,
      failed: true,
      proceed: () => proceed(chatId),
      transcript,
    })
  }
