import { Chat } from '@ai-sdk/react'
import { asyncIteratorToStream } from '@orpc/client'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatModelId, ChatModelPick } from '@tamery/ai/models/list'
import { AUTO_MODEL, chatModels, servesModel } from '@tamery/ai/models/list'
import type { ChatOnFinishCallback } from 'ai'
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

// WARN: Mirrors the server's order: the first turned-on provider serving the pick answers, and only one leading as an agent on this computer runs here.
const leadingAgent = async (
  pick: ChatModelPick
): Promise<AgentProvider | null> => {
  if (!window.electron) {
    return null
  }
  const [providers, agents] = await Promise.all([
    queryClient.ensureQueryData(aiProvidersQueryOptions),
    queryClient.ensureQueryData(agentsQuery),
  ])
  const model = chatModels.find(({ id }) => id === pick)
  const lead = providers.find(
    (provider) =>
      provider.enabled &&
      (pick === AUTO_MODEL || (model && servesModel(provider, model))) &&
      !(provider.kind === 'tamery' && provider.status === 'limited') &&
      (provider.kind !== 'agent' ||
        agents.some(({ id }) => id === provider.agentId))
  )
  return lead?.kind === 'agent' && lead.agentId
    ? { agentId: lead.agentId, id: lead.id, name: lead.name ?? '' }
    : null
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
          if (!data.subagent && (await leadingAgent(pick.model))) {
            return null
          }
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
          const stream = async (fellBackFrom?: string) =>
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
          const provider = data.subagent ? null : await leadingAgent(pick.model)
          if (!provider || !message) {
            return stream()
          }
          return sendToAgent({
            abortSignal,
            chatId: data.chatId,
            connectionResourceId: data.connectionResourceId,
            fallBack: () => stream(provider.id),
            fresh: trigger === 'regenerate-message' || messageId !== undefined,
            message,
            provider,
          })
        },
      },
    })
    return chat
  },
  {
    cacheKey: ({ chatId }) => chatId,
  }
)
