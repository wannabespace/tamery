import { Chat } from '@ai-sdk/react'
import { asyncIteratorToStream } from '@orpc/client'
import type { AppUIMessage } from '@tamery/ai/message'
import { isRelayed } from '@tamery/ai/message'
import type { ChatModelId, ChatModelPick } from '@tamery/ai/models/list'
import { servesPick } from '@tamery/ai/models/list'
import type { ChatOnFinishCallback, UIMessageChunk } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { memoize } from 'memoza'
import { v7 } from 'uuid'

import { aiProvidersQueryOptions } from '~/core/user/ai-providers'
import { orpc } from '~/lib/orpc'
import { queryClient } from '~/lib/query-client'

import type { AgentProvider } from '../agent/agent-transport'
import { saveAgentAnswer, sendToAgent } from '../agent/agent-transport'
import { agentsQuery } from '../agent/agents'
import { autoApprove } from '../approval/auto-approval'
import {
  chatModelOptionsValue,
  chatModelValue,
  unreadChatsValue,
} from '../stores'
import { chatToolRuns } from '../tools/chat-tools'

const modelPick = (model: ChatModelPick = chatModelValue.get()) => ({
  ...chatModelOptionsValue.get()[model],
  model,
})

// WARN: The list's agents lead it (the server keeps them first): the ones on this computer serving the pick run here in order, before the server takes the rest. An agent added elsewhere is skipped, as the server skips Tamery when it cannot pay.
const leadingAgents = async (pick: ChatModelPick): Promise<AgentProvider[]> => {
  if (!window.electron) {
    return []
  }
  const [providers, agents] = await Promise.all([
    queryClient.query({ ...aiProvidersQueryOptions, staleTime: 'static' }),
    queryClient.query({ ...agentsQuery, staleTime: 'static' }),
  ])
  const serving = providers.filter(
    (provider) =>
      provider.enabled &&
      servesPick(provider, pick) &&
      !(provider.kind === 'tamery' && provider.status === 'limited')
  )
  const firstServer = serving.findIndex(({ kind }) => kind !== 'agent')
  return serving
    .slice(0, firstServer === -1 ? serving.length : firstServer)
    .flatMap(({ agentId, id, name }) =>
      agentId && agents.some((agent) => agent.id === agentId)
        ? [{ agentId, id, name: name ?? '' }]
        : []
    )
}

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
    model?: ChatModelId
    subagent?: { parentChatId: string; title: string }
  }) => {
    const chat: Chat<AppUIMessage> = new Chat<AppUIMessage>({
      generateId: v7,
      id: data.chatId,
      onFinish: (event) => {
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
          void saveAgentAnswer({
            chatId: data.chatId,
            connectionResourceId: data.connectionResourceId,
            messages: [asked, event.message],
            provider,
          })
        }
      },
      onToolCall: ({ toolCall }) => {
        void chatToolRuns.answer(chat, toolCall, data.connectionResourceId)
        if (!toolCall.dynamic && toolCall.toolName === 'execute') {
          void autoApprove({
            chat,
            connectionResourceId: data.connectionResourceId,
            input: toolCall.input,
            toolCallId: toolCall.toolCallId,
            transcript: chat.messages,
          })
        }
      },
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
      transport: {
        reconnectToStream: async ({ abortSignal }) => {
          const pick = modelPick(data.model)
          const chunks = await orpc.ai.attachStream.call(
            { chatId: data.chatId, ...pick },
            { context: { silent: true }, signal: abortSignal }
          )
          const first = await chunks.next()
          if (first.done) {
            return null
          }
          return asyncIteratorToStream(
            (async function* reconnectToStream() {
              yield first.value
              yield* chunks
            })()
          )
        },
        sendMessages: async ({ abortSignal, messageId, messages, trigger }) => {
          const pick = modelPick(data.model)
          const stream = async (fellBackFrom?: string[]) =>
            asyncIteratorToStream(
              await orpc.ai.stream.call(
                {
                  chatId: data.chatId,
                  connectionResourceId: data.connectionResourceId,
                  fellBackFrom,
                  messages: messages.slice(-1),
                  subagent: data.subagent,
                  ...pick,
                },
                { context: { silent: true }, signal: abortSignal }
              )
            )
          const message = messages.at(-1)
          // WARN: Another chat's message runs on the server, with the tools it limits a relay to; an agent would run it with the user's.
          if (!message || data.subagent || isRelayed(message)) {
            return stream()
          }
          const agents = await leadingAgents(pick.model)
          const tryFrom = (
            index: number
          ): Promise<ReadableStream<UIMessageChunk>> => {
            const provider = agents[index]
            return provider
              ? sendToAgent({
                  abortSignal,
                  chatId: data.chatId,
                  connectionResourceId: data.connectionResourceId,
                  fallBack: () => tryFrom(index + 1),
                  fresh:
                    trigger === 'regenerate-message' || messageId !== undefined,
                  message,
                  provider,
                })
              : stream(index === 0 ? undefined : agents.map(({ id }) => id))
          }
          return tryFrom(0)
        },
      },
    })
    return chat
  },
  {
    cacheKey: ({ chatId }) => chatId,
  }
)
