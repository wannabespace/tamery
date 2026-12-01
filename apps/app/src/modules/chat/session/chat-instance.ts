import { Chat } from '@ai-sdk/react'
import { asyncIteratorToStream } from '@orpc/client'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatModelId, ChatModelPick } from '@tamery/ai/models/list'
import type { ChatOnFinishCallback } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { memoize } from 'memoza'
import { v7 } from 'uuid'

import { getCollections } from '~/core/collections'
import { orpc } from '~/lib/orpc'
import { runtime } from '~/lib/runtime'

import { saveAgentAnswer, sendToAgent } from '../agent/agent-transport'
import { autoApprove } from '../approval/auto-approval'
import {
  chatModelOptionsValue,
  chatModelValue,
  startedAgentChatsStore,
  unreadChatsValue,
} from '../stores'
import { chatToolRuns } from '../tools/chat-tools'

const modelPick = (model: ChatModelPick = chatModelValue.get()) => ({
  ...chatModelOptionsValue.get()[model],
  model,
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
    model?: ChatModelId
    subagent?: { parentChatId: string; title: string }
  }) => {
    const agentTurn = () => {
      const agent =
        getCollections().chatsCollection.get(data.chatId)?.agent ??
        startedAgentChatsStore.get()[data.chatId]
      return (
        agent && {
          agent,
          chatId: data.chatId,
          connectionResourceId: data.connectionResourceId,
        }
      )
    }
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
        const turn = agentTurn()
        const asked = event.messages.at(-2)
        if (
          turn &&
          asked &&
          event.message.role === 'assistant' &&
          event.message.parts.length > 0
        ) {
          void runtime.runPromise(
            saveAgentAnswer({ ...turn, messages: [asked, event.message] })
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
      sendAutomaticallyWhen: lastAssistantMessageIsCompleteWithToolCalls,
      transport: {
        reconnectToStream: async ({ abortSignal }) => {
          if (agentTurn()) {
            return null
          }
          const chunks = await orpc.ai.attachStream.call(
            { chatId: data.chatId, ...modelPick(data.model) },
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
          const turn = agentTurn()
          const message = messages.at(-1)
          if (turn && message) {
            return runtime.runPromise(
              sendToAgent({
                ...turn,
                abortSignal,
                fresh:
                  trigger === 'regenerate-message' || messageId !== undefined,
                message,
              })
            )
          }
          return asyncIteratorToStream(
            await orpc.ai.stream.call(
              {
                chatId: data.chatId,
                connectionResourceId: data.connectionResourceId,
                messages: messages.slice(-1),
                subagent: data.subagent,
                ...modelPick(data.model),
              },
              { context: { silent: true }, signal: abortSignal }
            )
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
