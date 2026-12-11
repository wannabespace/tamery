import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { mergeMessages } from '@tamery/ai/message'
import { Clock, Effect, FiberMap, Predicate, Scope } from 'effect'
import { RpcClientError } from 'effect/rpc'

import type { ChatSend } from './instance'
import { retryTurn } from './retry-turn'
import { getStoredMessages } from './stored-messages'
import type { ChatCollections } from './transcript-query'

export interface LimitWait {
  answerIds: readonly string[]
  askedId: string
  connectionResourceId: string
  isAccepted: boolean
  pick: ChatSend['pick']
  providerId: string
  resetsAt: number | null
  resumeAt: number
}

type Waits = Record<string, LimitWait>

type Skipped = Record<string, Record<string, number>>

interface Store<T> {
  get: () => T
  set: (update: (value: T) => T) => unknown
}

interface LimitHost {
  capture: (event: string, properties?: Record<string, unknown>) => void
  waits: Store<Waits>
}

interface PausedChat {
  chatId: string
  connectionResourceId: string
  pick: ChatSend['pick']
}

const RETRY_MS = 30 * 60_000
const RESET_SLACK_MS = 30_000

export const getResumeOf = (messages: AppUIMessage[]) => {
  const index = messages.findLastIndex(({ role }) => role === 'user')
  const asked = messages[index]
  return asked
    ? {
        answerIds: messages.slice(index + 1).map(({ id }) => id),
        askedId: asked.id,
      }
    : null
}

export const createLimitWaits = ({
  capture,
  skipped,
  waits,
}: LimitHost & { skipped: Store<Skipped> }) => {
  const stopWaiting = (chatId: string) => {
    waits.set(({ [chatId]: _, ...others }) => others)
  }

  const waitForLimit = (
    { chatId, connectionResourceId, pick }: PausedChat,
    {
      kind,
      messages,
      providerId,
      resetsAt,
    }: {
      kind: string
      messages: AppUIMessage[]
      providerId: string
      resetsAt: number | null
    }
  ) => {
    const resumeOf = getResumeOf(messages)
    if (!resumeOf) {
      return
    }
    const now = Date.now()
    capture('ai_chat_limit_waited', { kind, reset_known: resetsAt !== null })
    waits.set((all) => ({
      ...all,
      [chatId]: {
        ...resumeOf,
        connectionResourceId,
        isAccepted: false,
        pick,
        providerId,
        resetsAt,
        // WARN(engine): A reset already past on this clock is still the provider's; only one never told waits the fixed retry.
        resumeAt:
          resetsAt === null
            ? now + RETRY_MS
            : Math.max(resetsAt, now) + RESET_SLACK_MS,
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
    // WARN(race): A reset looked up after the pause fills in only that pause, never one the user dismissed or a newer limit.
    learnReset: (
      chatId: string,
      providerId: string,
      resetsAt: number | null
    ) => {
      waits.set((all) => {
        const wait = all[chatId]
        return resetsAt !== null &&
          wait?.providerId === providerId &&
          wait.resetsAt === null
          ? {
              ...all,
              [chatId]: {
                ...wait,
                resetsAt,
                resumeAt: Math.max(resetsAt, Date.now()) + RESET_SLACK_MS,
              },
            }
          : all
      })
    },
    forgetLimits: (chatId: string) => {
      stopWaiting(chatId)
      skipped.set(({ [chatId]: _, ...chats }) => chats)
    },
    getSkipped: (chatId: string) =>
      Object.entries(skipped.get()[chatId] ?? {}).flatMap(([id, until]) =>
        until > Date.now() ? [id] : []
      ),
    // WARN(contract): A provider the user moved off at its limit is skipped by this chat until it resets, the server told too, so the picker's promise holds.
    skipProvider: (chatId: string, { providerId, resumeAt }: LimitWait) => {
      skipped.set((chats) => ({
        ...Object.fromEntries(
          Object.entries(chats).filter(([, providers]) =>
            Object.values(providers).some((until) => until > Date.now())
          )
        ),
        [chatId]: { ...chats[chatId], [providerId]: resumeAt },
      }))
    },
    stopWaiting,
    waitForLimit,
    // WARN(contract): Only a limit this turn hit with a reset its provider told pauses: a 429 or empty balance with none would wait forever, and Tamery's means its own account.
    waitIfLimited: (
      chat: PausedChat,
      {
        isError,
        message,
        messages,
      }: { isError: boolean; message: AppUIMessage; messages: AppUIMessage[] }
    ) => {
      const limited = message.metadata?.failedProviders?.find(
        ({ kind, resetsAt, status }) =>
          kind !== 'agent' &&
          kind !== 'tamery' &&
          status === 'limited' &&
          resetsAt !== undefined
      )
      if (isError && limited?.resetsAt) {
        waitForLimit(chat, {
          kind: limited.kind,
          messages,
          providerId: limited.id,
          resetsAt: limited.resetsAt,
        })
      }
    },
  }
}

export const createLimitResume = ({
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
}) => {
  const running = Effect.runSync(
    FiberMap.make<string>().pipe(Scope.provide(Scope.makeUnsafe()))
  )
  const forget = (chatId: string, wait: LimitWait) =>
    waits.set(({ [chatId]: current, ...others }) =>
      current === undefined || current.resumeAt === wait.resumeAt
        ? others
        : { ...others, [chatId]: current }
    )

  // WARN(race): The wait read before the sync is claimed only if it is still the one stored: "Don't wait" or a newer limit may have replaced it meanwhile.
  const resume = Effect.fn(function* resume(chatId: string) {
    const due = waits.get()[chatId]
    if (!due || due.resumeAt > (yield* Clock.currentTimeMillis)) {
      return
    }
    const collections = getCollections()
    yield* Effect.all(
      [
        Effect.promise(() => collections.chatsCollection.stateWhenReady()),
        Effect.promise(() =>
          collections.chatsMessagesCollection.stateWhenReady()
        ),
        Effect.promise(() =>
          collections.chatsMessagesPartsCollection.stateWhenReady()
        ),
      ],
      { concurrency: 'unbounded' }
    )
    if (waits.get()[chatId]?.resumeAt !== due.resumeAt) {
      return
    }
    // WARN(race): Pushed a retry ahead, not removed: a send the network loses stays paused, and another window skips it until then.
    const wait = {
      ...due,
      resumeAt: (yield* Clock.currentTimeMillis) + RETRY_MS,
    }
    waits.set((all) => ({ ...all, [chatId]: wait }))
    if (!collections.chatsCollection.has(chatId)) {
      return forget(chatId, wait)
    }
    const chat = getChat({
      chatId,
      connectionResourceId: wait.connectionResourceId,
    })
    const transcript = mergeMessages(
      getStoredMessages(collections, chatId),
      chat.messages
    )
    if (getResumeOf(transcript)?.askedId !== wait.askedId) {
      return forget(chatId, wait)
    }
    capture('ai_chat_limit_resumed')
    yield* retryTurn({
      chat,
      proceed: () => proceed(chatId),
      resume: {
        pick: wait.pick,
        resumeOf: { answerIds: wait.answerIds, askedId: wait.askedId },
      },
      transcript,
    })
    if (chat.error instanceof RpcClientError.RpcClientError) {
      return
    }
    // WARN(race): The server refuses a chat that went on elsewhere since the pause, so nothing newer is cut.
    if (Predicate.isTagged(chat.error, 'Conflict')) {
      chat.clearError()
    }
    forget(chatId, wait)
  })

  return (chatIds: string[]) =>
    Effect.forEach(
      chatIds,
      (chatId) =>
        FiberMap.run(running, chatId, resume(chatId), { onlyIfMissing: true }),
      { discard: true }
    )
}
