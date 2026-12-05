import { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { AUTO_MODEL, servesModel } from '@tamery/ai/models/settings'
import type { ChatOnFinishCallback, UIMessageChunk } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { Context, Effect, Option, Stream } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { memoize } from 'memoza'

import { refreshAi } from '~/core/settings/refresh-ai'
import {
  aiProvidersQueryOptions,
  isChatBlockError,
} from '~/core/user/ai-providers'
import { getLocalMcpTools } from '~/core/user/mcp-servers'
import { ApiClient } from '~/lib/api'
import { queryClient } from '~/lib/query-client'
import { rpc } from '~/lib/rpc'
import { runtime } from '~/lib/runtime'

import type { FailedAgent } from '../agent/agent-transport'
import { saveAgentAnswer, sendToAgent } from '../agent/agent-transport'
import { agentsQuery } from '../agent/agents'
import { autoApprove } from '../approval/auto-approval'
import { chatModelsQuery } from '../model/chat-models'
import {
  chatModelOptionsValue,
  chatModelValue,
  chatProviderPinsValue,
  getPinnedProvider,
  unreadChatsValue,
} from '../stores'
import { chatToolRuns } from '../tools/chat-tools'

const modelPick = (model = chatModelValue.get()) => ({
  ...chatModelOptionsValue.get()[model],
  model,
})

// WARN(security): An agent takes only the user's own words (`saveAgentTurn` refuses the rest); tool results, mentions, files or relayed messages go to the server and its limits.
const isAgentQuestion = (message: AppUIMessage) =>
  message.role === 'user' && message.parts.every(({ type }) => type === 'text')

// WARN(contract): A pin whose provider is gone is dropped, but one turned off is sent, so the server refuses the turn instead of falling back.
const pinnedProviderId = (chatId: string) =>
  Effect.tryPromise(() =>
    queryClient.query({ ...aiProvidersQueryOptions, staleTime: 'static' })
  ).pipe(
    Effect.map((providers) => getPinnedProvider(providers, chatId)?.id),
    Effect.orElseSucceed(() => chatProviderPinsValue.get()[chatId])
  )

// WARN(contract): Agents on this computer serving the pick run first, in order, before the server; one added elsewhere is skipped, a pinned one never passes it on.
const leadingAgents = Effect.fn(function* leadingAgents(
  pick: string,
  chatId: string,
  message: AppUIMessage
) {
  const providers = yield* Effect.promise(() =>
    queryClient.query({ ...aiProvidersQueryOptions, staleTime: 'static' })
  )
  const pinned = getPinnedProvider(providers, chatId)
  const unreached = (reason: string) =>
    pinned?.kind === 'agent'
      ? Effect.fail(new Error(`${pinned.name} ${reason}`))
      : Effect.succeed([])
  if (!window.electron) {
    return yield* unreached('runs only in the desktop app where you added it.')
  }
  if (!isAgentQuestion(message)) {
    return yield* unreached(
      'takes only typed messages. Use any provider for SQL you run, files, mentions or messages from other chats.'
    )
  }
  const agents = yield* Effect.promise(() =>
    queryClient.query({ ...agentsQuery, staleTime: 'static' })
  )
  const local = providers.flatMap((provider) =>
    provider.kind === 'agent' &&
    provider.enabled &&
    (!pinned || pinned === provider) &&
    agents.some(({ id }) => id === provider.agentId)
      ? [provider]
      : []
  )
  if (local.length === 0) {
    return yield* unreached(
      'is not set up on this computer. Open the chat where it runs, or use any provider.'
    )
  }
  if (pick !== AUTO_MODEL) {
    // WARN(contract): Only a picked series reads the catalog; one that cannot be read leaves the turn to the server, which answers or refuses the pick.
    const catalog = yield* Effect.tryPromise(() =>
      queryClient.query({
        ...chatModelsQuery(agents.map(({ id }) => id)),
        staleTime: 'static',
      })
    ).pipe(Effect.option)
    if (Option.isNone(catalog)) {
      return []
    }
    const picked = catalog.value.models.find(({ series }) => series === pick)
    if (!picked || !local.some((provider) => servesModel(provider, picked))) {
      return yield* unreached(
        'does not run this model. Pick one it runs, or use any provider.'
      )
    }
    return local.filter((provider) => servesModel(provider, picked))
  }
  return local
})

type FinishListener = Parameters<ChatOnFinishCallback<AppUIMessage>>[0]

const finishListeners = new Map<string, Set<(event: FinishListener) => void>>()

export const onChatFinish = (
  chatId: string,
  listener: (event: FinishListener) => void
) => {
  const listeners = finishListeners.get(chatId) ?? new Set()
  finishListeners.set(chatId, listeners.add(listener))
  return () => listeners.delete(listener)
}

export const getChatInstance = memoize(
  (data: {
    chatId: string
    connectionResourceId: string
    model?: string
    subagent?: { parentChatId: string; title: string }
  }) => {
    const chat: Chat<AppUIMessage> = new Chat<AppUIMessage>({
      generateId: SecureRandom.uuidV7Unsafe,
      id: data.chatId,
      onError: (error) => {
        if (isChatBlockError(error)) {
          void refreshAi()
        }
      },
      onFinish: (event) => {
        void queryClient.invalidateQueries({
          queryKey: rpc.ListChatModels.key(),
        })
        if (!data.subagent && !event.isAbort) {
          unreadChatsValue.set((ids) => [...new Set([...ids, data.chatId])])
        }
        for (const listener of finishListeners.get(data.chatId) ?? []) {
          listener(event)
        }
        const provider = event.message.metadata?.provider
        const asked = event.messages.at(-2)
        if (
          provider?.kind === 'agent' &&
          asked &&
          event.message.role === 'assistant' &&
          event.message.parts.length > 0
        ) {
          void runtime.runPromise(
            saveAgentAnswer({
              chatId: data.chatId,
              connectionResourceId: data.connectionResourceId,
              messages: [asked, event.message],
              provider,
            })
          )
        }
      },
      onToolCall: ({ toolCall }) => {
        void runtime.runPromise(
          chatToolRuns.answer(chat, toolCall, data.connectionResourceId)
        )
        if (!toolCall.dynamic && toolCall.toolName === 'execute') {
          void runtime.runPromise(
            autoApprove({
              chat,
              connectionResourceId: data.connectionResourceId,
              input: toolCall.input,
              toolCallId: toolCall.toolCallId,
              transcript: chat.messages,
            })
          )
        }
      },
      // WARN(race): A read that answers after Stop completes the step; without this gate the SDK sends the stopped turn on.
      sendAutomaticallyWhen: (options) =>
        !chatToolRuns.isStopped(data.chatId) &&
        lastAssistantMessageIsCompleteWithToolCalls(options),
      transport: {
        reconnectToStream: async ({ abortSignal }) => {
          const pick = modelPick(data.model)
          const providerId = await runtime.runPromise(
            pinnedProviderId(data.chatId)
          )
          const localTools = data.subagent
            ? undefined
            : await getLocalMcpTools()
          const [probe, chunks] = Stream.toReadableStreamWith(
            Stream.unwrap(
              ApiClient.pipe(
                Effect.map((api) =>
                  api.AttachChatStream({
                    chatId: data.chatId,
                    localTools,
                    providerId,
                    ...pick,
                  })
                )
              )
            ),
            await runtime.context(),
            { signal: abortSignal }
          ).tee()
          const reader = probe.getReader()
          const { done } = await reader.read()
          void reader.cancel()
          return done ? null : chunks
        },
        sendMessages: ({ abortSignal, messageId, messages, trigger }) => {
          // WARN(race): An automatic continuation gated before Stop arrives here after it, so only a user's message or regenerate lifts the stop.
          if (
            trigger === 'regenerate-message' ||
            messages.at(-1)?.role === 'user'
          ) {
            chatToolRuns.proceed(data.chatId)
          }
          const pick = modelPick(data.model)
          const stream = Effect.fn(function* stream(
            failedProviders: FailedAgent[] = []
          ) {
            const providerId = yield* pinnedProviderId(data.chatId)
            const localTools = data.subagent
              ? undefined
              : yield* Effect.promise(getLocalMcpTools)
            const api = yield* ApiClient
            return Stream.toReadableStreamWith(
              api.StreamChat({
                chatId: data.chatId,
                connectionResourceId: data.connectionResourceId,
                failedProviders: failedProviders.map(({ id, status }) => ({
                  id,
                  status,
                })),
                localTools,
                messages: messages.slice(-1),
                providerId,
                subagent: data.subagent,
                ...pick,
              }),
              Context.empty(),
              { signal: abortSignal }
            )
          })
          const message = messages.at(-1)
          return runtime.runPromise(
            Effect.gen(function* sendMessages() {
              if (!message || data.subagent) {
                return yield* stream()
              }
              const startedAt = Date.now()
              const agents = yield* leadingAgents(
                pick.model,
                data.chatId,
                message
              )
              const tryFrom = (
                index: number,
                failedProviders: FailedAgent[]
              ): Effect.Effect<
                ReadableStream<UIMessageChunk>,
                unknown,
                ApiClient
              > => {
                const provider = agents[index]
                return provider
                  ? sendToAgent({
                      abortSignal,
                      chatId: data.chatId,
                      connectionResourceId: data.connectionResourceId,
                      failedProviders,
                      fallBack: (failure, failed) =>
                        provider.id === chatProviderPinsValue.get()[data.chatId]
                          ? Effect.andThen(ApiClient, (api) =>
                              api.RecordAgentFailure({
                                id: provider.id,
                                startedAt,
                                status: failed.status,
                              })
                            ).pipe(
                              Effect.ignore,
                              Effect.andThen(Effect.fail(failure))
                            )
                          : tryFrom(index + 1, [...failedProviders, failed]),
                      fresh:
                        trigger === 'regenerate-message' ||
                        messageId !== undefined,
                      message,
                      provider,
                    })
                  : stream(failedProviders)
              }
              return yield* tryFrom(0, [])
            })
          )
        },
      },
    })
    return chat
  },
  {
    cacheKey: ({ chatId }) => chatId,
  }
)
