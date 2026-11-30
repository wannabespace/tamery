import { Chat } from '@ai-sdk/react'
import { asyncIteratorToStream } from '@orpc/client'
import type { AppUIMessage } from '@tamery/ai/message'
import type { ChatModelId, ChatModelPick } from '@tamery/ai/models/list'
import type { ChatOnFinishCallback } from 'ai'
import { lastAssistantMessageIsCompleteWithToolCalls } from 'ai'
import { memoize } from 'memoza'
import { v7 } from 'uuid'

import { orpc } from '~/lib/orpc'

import { sendToAgent } from '../agent/agent-transport'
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

type FinishListener = Parameters<ChatOnFinishCallback<AppUIMessage>>[0]

const finishListeners = new Map<string, (event: FinishListener) => void>()

export const onChatFinish = (
  chatId: string,
  listener: (event: FinishListener) => void
) => {
  finishListeners.set(chatId, listener)
  return () => finishListeners.delete(chatId)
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
        finishListeners.get(data.chatId)?.(event)
        const asked = chat.messages.findLast(({ role }) => role === 'user')
        if (
          asked?.metadata?.agent &&
          event.message.role === 'assistant' &&
          event.message.parts.length > 0
        ) {
          void orpc.chats.saveAgentTurn.call({
            chatId: data.chatId,
            connectionResourceId: data.connectionResourceId,
            messages: [asked, event.message],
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
        sendMessages: async ({ abortSignal, messages }) => {
          const turn = messages.at(-1)
          const agent = turn?.metadata?.agent
          if (turn && agent) {
            return sendToAgent({
              abortSignal,
              agent,
              chatId: data.chatId,
              message: turn,
            })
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
