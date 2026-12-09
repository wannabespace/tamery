import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { StoppedByUser, ToolCallRefused } from '@tamery/chat/errors'
import { noop } from '@tamery/shared/utils'
import { Deferred, Effect } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { getCollections } from '~/core/collections'

import { getChatInstance, onChatFinish } from '../session/chat-instance'
import { ANSWER_LIMIT } from '../subagents/subagents'
import { onHeldCall } from '../tools/tool-call-claim'
import { getTurnEnd } from './chat-status'
import { readChatStatus } from './read-chat-status'
import { onStatusChange } from './use-live-status'

type Output = ChatTools['message_chat']['output']

export const MAX_MESSAGES_PER_TURN = 3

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
      new ToolCallRefused({
        message: `No chat has the id "${input.chatId}".`,
      })
    )
  }
  if (target.id === sender.id) {
    return yield* Effect.fail(
      new ToolCallRefused({ message: 'A chat cannot message itself.' })
    )
  }
  const sent = sender.messages
    .slice(sender.messages.findLastIndex(({ role }) => role === 'user') + 1)
    .flatMap(({ parts }) => parts)
    .filter((part) => part.type === 'tool-message_chat').length
  if (sent > MAX_MESSAGES_PER_TURN) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `At most ${MAX_MESSAGES_PER_TURN} messages to other chats per answer.`,
      })
    )
  }
  const status = yield* readChatStatus(target)
  if (status === 'running' || status === 'waiting') {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `That chat is ${status === 'running' ? 'working' : 'waiting for the user'}, so it cannot take a message now.`,
      })
    )
  }

  const chatId = target.id
  const instance = getChatInstance({
    chatId,
    connectionResourceId: target.connectionResourceId,
  })
  const answered = yield* Deferred.make<Output, StoppedByUser>()
  const messageId = SecureRandom.uuidV7Unsafe()
  // WARN(race): Another sender may message this chat at once, so only the turn that asked our message answers us.
  const isOurs = (messages: AppUIMessage[]) =>
    messages.findLast(({ role }) => role === 'user')?.id === messageId
  // WARN(contract): Without wait, report running only once the other chat streams: a refused send (busy elsewhere, spent budget) must read as failed.
  const stopWatching = input.wait
    ? noop
    : onStatusChange(instance, () => {
        if (instance.status === 'streaming' && isOurs(instance.messages)) {
          Deferred.doneUnsafe(
            answered,
            Effect.succeed({ answer: null, chatId, status: 'running' })
          )
        }
      })
  const report = (ended: Output['status'], message: AppUIMessage) =>
    Deferred.doneUnsafe(
      answered,
      Effect.succeed({
        answer:
          ended === 'stopped' || ended === 'failed'
            ? null
            : textFromMessage(message).slice(0, ANSWER_LIMIT) || null,
        chatId,
        status: ended,
      })
    )
  const stopListening = onChatFinish(
    chatId,
    ({ isAbort, isError, message, messages }) => {
      const ended = getTurnEnd({ isAbort, isError, message })
      if (ended && isOurs(messages)) {
        report(ended, message)
      }
    }
  )
  // WARN(contract): A read held until the connection is reachable ends no turn, so the sender learns it waits on the user.
  const stopHolding = onHeldCall(instance, (message) => {
    if (isOurs(instance.messages)) {
      report('waiting', message)
    }
  })
  const abort = () =>
    Deferred.doneUnsafe(answered, Effect.fail(new StoppedByUser()))
  signal.addEventListener('abort', abort, { once: true })
  if (signal.aborted) {
    abort()
  } else {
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
  }
  return yield* Deferred.await(answered).pipe(
    Effect.ensuring(
      Effect.sync(() => {
        stopWatching()
        stopListening()
        stopHolding()
        signal.removeEventListener('abort', abort)
      })
    )
  )
})
