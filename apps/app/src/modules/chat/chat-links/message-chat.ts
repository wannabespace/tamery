import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { isToolUIPart } from 'ai'

import { getCollections } from '~/core/collections'

import { getChatInstance, onChatFinish } from '../session/chat-instance'
import { ANSWER_LIMIT, lastStep } from '../subagents/subagents'
import { awaitsUser } from '../tools/chat-tool-types'
import { readChatStatus } from './read-chat-status'

type Output = ChatTools['message_chat']['output']

export const MAX_MESSAGES_PER_TURN = 3

export const countTurnMessages = (messages: AppUIMessage[]) =>
  messages
    .slice(messages.findLastIndex(({ role }) => role === 'user') + 1)
    .flatMap(({ parts }) => parts)
    .filter((part) => part.type === 'tool-message_chat').length

export const messageChat = async ({
  input,
  sender,
  signal,
}: {
  input: ChatTools['message_chat']['input']
  sender: Chat<AppUIMessage>
  signal: AbortSignal
}): Promise<Output> => {
  const { chatsCollection, connectionsResourcesCollection } = getCollections()
  const target = chatsCollection.get(input.chatId)
  if (
    !target ||
    target.parentChatId ||
    !connectionsResourcesCollection.has(target.connectionResourceId)
  ) {
    throw new Error(`No chat has the id "${input.chatId}".`)
  }
  if (target.agent) {
    throw new Error(
      `That chat runs on the user's own agent (${target.agent.name}), so it cannot take a message from another chat.`
    )
  }
  if (target.id === sender.id) {
    throw new Error('A chat cannot message itself.')
  }
  if (countTurnMessages(sender.messages) > MAX_MESSAGES_PER_TURN) {
    throw new Error(
      `At most ${MAX_MESSAGES_PER_TURN} messages to other chats per answer.`
    )
  }
  const status = await readChatStatus(target)
  if (status === 'running' || status === 'waiting') {
    throw new Error(
      `That chat is ${status === 'running' ? 'working' : 'waiting for the user'}, so it cannot take a message now.`
    )
  }

  const chatId = target.id
  const answered = Promise.withResolvers<Output>()
  const stopListening = input.wait
    ? onChatFinish(chatId, ({ isAbort, isError, message }) => {
        const answer = textFromMessage(message).slice(0, ANSWER_LIMIT) || null
        if (isAbort || isError) {
          answered.resolve({
            answer: null,
            chatId,
            status: isAbort ? 'stopped' : 'failed',
          })
        } else if (message.parts.some(awaitsUser)) {
          answered.resolve({ answer, chatId, status: 'waiting' })
        } else if (!lastStep(message).some(isToolUIPart)) {
          answered.resolve({ answer, chatId, status: 'done' })
        }
      })
    : null
  void getChatInstance({
    chatId,
    connectionResourceId: target.connectionResourceId,
  }).sendMessage({
    parts: [
      {
        data: {
          chatId: sender.id,
          title: chatsCollection.get(sender.id)?.title ?? null,
        },
        type: 'data-sender',
      },
      { text: input.message, type: 'text' },
    ],
    role: 'user',
  })
  if (!stopListening) {
    return { answer: null, chatId, status: 'running' }
  }

  const abort = () => answered.reject(new Error('Stopped by the user.'))
  signal.addEventListener('abort', abort, { once: true })
  try {
    return await answered.promise
  } finally {
    stopListening()
    signal.removeEventListener('abort', abort)
  }
}
