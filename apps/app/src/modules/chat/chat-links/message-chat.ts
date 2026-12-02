import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { noop } from '@tamery/shared/utils'
import { isToolUIPart } from 'ai'
import { Deferred, Effect } from 'effect'
import { v7 } from 'uuid'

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

export const messageChat = Effect.fn(function* messageChat({
  input,
  sender,
  signal,
}: {
  input: ChatTools['message_chat']['input']
  sender: Chat<AppUIMessage>
  signal: AbortSignal
}) {
  const { chatsCollection, connectionsResourcesCollection } = getCollections()
  const target = chatsCollection.get(input.chatId)
  if (
    !target ||
    target.parentChatId ||
    !connectionsResourcesCollection.has(target.connectionResourceId)
  ) {
    return yield* Effect.fail(
      new Error(`No chat has the id "${input.chatId}".`)
    )
  }
  if (target.id === sender.id) {
    return yield* Effect.fail(new Error('A chat cannot message itself.'))
  }
  if (countTurnMessages(sender.messages) > MAX_MESSAGES_PER_TURN) {
    return yield* Effect.fail(
      new Error(
        `At most ${MAX_MESSAGES_PER_TURN} messages to other chats per answer.`
      )
    )
  }
  const status = yield* readChatStatus(target)
  if (status === 'running' || status === 'waiting') {
    return yield* Effect.fail(
      new Error(
        `That chat is ${status === 'running' ? 'working' : 'waiting for the user'}, so it cannot take a message now.`
      )
    )
  }

  const chatId = target.id
  const instance = getChatInstance({
    chatId,
    connectionResourceId: target.connectionResourceId,
  })
  const answered = yield* Deferred.make<Output, Error>()
  const messageId = v7()
  // WARN(race): Another sender may message this chat at once, so only the turn that asked our message answers us.
  const isOurs = (messages: AppUIMessage[]) =>
    messages.findLast(({ role }) => role === 'user')?.id === messageId
  // WARN(contract): Without wait, report running only once the other chat streams: a refused send (busy elsewhere, spent budget) must read as failed.
  const stopWatching = input.wait
    ? noop
    : instance['~registerStatusCallback'](() => {
        if (instance.status === 'streaming' && isOurs(instance.messages)) {
          Deferred.doneUnsafe(
            answered,
            Effect.succeed({ answer: null, chatId, status: 'running' })
          )
        }
      })
  const stopListening = onChatFinish(
    chatId,
    ({ isAbort, isError, message, messages }) => {
      if (!isOurs(messages)) {
        return
      }
      const answer = textFromMessage(message).slice(0, ANSWER_LIMIT) || null
      if (isAbort || isError) {
        Deferred.doneUnsafe(
          answered,
          Effect.succeed({
            answer: null,
            chatId,
            status: isAbort ? 'stopped' : 'failed',
          })
        )
      } else if (message.parts.some(awaitsUser)) {
        Deferred.doneUnsafe(
          answered,
          Effect.succeed({ answer, chatId, status: 'waiting' })
        )
      } else if (!lastStep(message).some(isToolUIPart)) {
        Deferred.doneUnsafe(
          answered,
          Effect.succeed({ answer, chatId, status: 'done' })
        )
      }
    }
  )
  void instance.sendMessage({
    id: messageId,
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
  const abort = () =>
    Deferred.doneUnsafe(
      answered,
      Effect.fail(new Error('Stopped by the user.'))
    )
  signal.addEventListener('abort', abort, { once: true })
  return yield* Deferred.await(answered).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        stopWatching()
        stopListening()
        signal.removeEventListener('abort', abort)
      })
    )
  )
})
