import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import {
  StoppedByUser,
  SubagentStopped,
  ToolCallRefused,
} from '@tamery/chat/errors'
import { Deferred, Effect, Exit } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import { runtime } from '~/core/runtime/runtime'

import { getTurnEnd } from '../chat-links/chat-status'
import { getChatInstance, onChatFinish } from '../session/chat-instance'
import { deliverMessage } from '../session/deliver'
import { chatQueueStore } from '../stores'
import { chatToolRuns } from '../tools/chat-tools'
import { onHeldCall } from '../tools/tool-call-claim'
import { setSubagentStatus, subagentsStore } from './subagents-store'

const MAX_RUNNING = 4
export const ANSWER_LIMIT = 8000

const getReport = (messages: AppUIMessage[]) =>
  messages
    .slice(1)
    .map((message) => {
      const text = textFromMessage(message)
      return message.role === 'user'
        ? `The user then told this subagent: ${text}`
        : text
    })
    .filter(Boolean)
    .join('\n\n')
    .slice(0, ANSWER_LIMIT)

export const spawnSubagent = Effect.fn(function* spawnSubagent({
  connectionResourceId,
  input,
  parent,
  signal,
  toolCallId,
}: {
  connectionResourceId: string
  input: ChatTools['spawn_agent']['input']
  parent: Chat<AppUIMessage>
  signal: AbortSignal
  toolCallId: string
}) {
  const running = subagentsStore
    .get()
    .filter(
      (agent) =>
        agent.parentChatId === parent.id &&
        (agent.status === 'running' || agent.status === 'waiting')
    )
  if (running.length >= MAX_RUNNING) {
    return yield* Effect.fail(
      new ToolCallRefused({
        message: `At most ${MAX_RUNNING} subagents run at once; wait for one to report.`,
      })
    )
  }

  const chatId = SecureRandom.uuidV7Unsafe()
  const child = getChatInstance({
    chatId,
    connectionResourceId,
    model: input.model,
    subagent: { parentChatId: parent.id, title: input.title },
  })
  subagentsStore.set((all) => [
    ...all,
    {
      chatId,
      parentChatId: parent.id,
      status: 'running',
      title: input.title,
      toolCallId,
    },
  ])
  posthog.capture('ai_chat_subagent_spawned', {
    series: input.model ?? 'user',
    running: running.length + 1,
  })

  const report = yield* Deferred.make<
    ChatTools['spawn_agent']['output'],
    SubagentStopped | StoppedByUser
  >()
  const stopListening = onChatFinish(
    chatId,
    ({ isAbort, isError, message }) => {
      const ended = getTurnEnd({ isAbort, isError, message })
      if (ended === 'stopped' || ended === 'failed') {
        Deferred.doneUnsafe(report, Effect.fail(new SubagentStopped()))
      } else if (ended === 'waiting') {
        setSubagentStatus(chatId, 'waiting')
      } else if (ended === 'done') {
        // WARN(race): Send the subagent's queue before it reports, or its answer never reaches the parent; the chat view may be closed.
        const [next, ...rest] = chatQueueStore(chatId).get()
        if (next && !chatToolRuns.isStopped(chatId)) {
          chatQueueStore(chatId).set(rest)
          void runtime.runPromise(
            deliverMessage(
              {
                chatId,
                connectionResourceId,
                send: (sent) => child.sendMessage(sent),
              },
              next
            )
          )
        } else {
          Deferred.doneUnsafe(
            report,
            Effect.succeed({
              answer: getReport(child.messages),
              chatId,
            })
          )
        }
      }
    }
  )
  // WARN(contract): A read held until the connection is reachable ends no turn, so the strip shows the subagent waits on the user.
  const stopHolding = onHeldCall(child, () =>
    setSubagentStatus(chatId, 'waiting')
  )
  const stopChild = () => {
    chatToolRuns.stop(chatId)
    void child.stop()
    void runtime.runPromise(
      Effect.andThen(ApiClient, (api) => api.AbortChatStream({ chatId }))
    )
  }
  const abort = () => {
    stopChild()
    Deferred.doneUnsafe(report, Effect.fail(new StoppedByUser()))
  }
  signal.addEventListener('abort', abort, { once: true })
  if (signal.aborted) {
    abort()
  } else {
    void child.sendMessage({
      parts: [{ text: input.task, type: 'text' }],
      role: 'user',
    })
  }

  return yield* Deferred.await(report).pipe(
    Effect.onInterrupt(() => Effect.sync(stopChild)),
    Effect.onExit((exit) =>
      Effect.sync(() => {
        setSubagentStatus(chatId, Exit.isSuccess(exit) ? 'done' : 'failed')
        stopListening()
        stopHolding()
        signal.removeEventListener('abort', abort)
      })
    )
  )
})
