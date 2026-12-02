import type { Chat } from '@ai-sdk/react'
import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ChatTools } from '@tamery/ai/tools'
import { isToolUIPart } from 'ai'
import { Deferred, Effect, Exit } from 'effect'
import { v7 } from 'uuid'

import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'
import { runtime } from '~/lib/runtime'

import { getChatInstance, onChatFinish } from '../session/chat-instance'
import { messageParts } from '../session/message-parts'
import { chatQueueStore } from '../stores'
import { awaitsUser } from '../tools/chat-tool-types'
import { chatToolRuns } from '../tools/chat-tools'
import { setSubagentStatus, subagentsStore } from './subagents-store'

const MAX_RUNNING = 4
export const ANSWER_LIMIT = 8000

export const lastStep = (message: AppUIMessage) =>
  message.parts.slice(
    message.parts.findLastIndex((part) => part.type === 'step-start') + 1
  )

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
      new Error(
        `At most ${MAX_RUNNING} subagents run at once; wait for one to report.`
      )
    )
  }

  const chatId = v7()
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
    Error
  >()
  const stopListening = onChatFinish(
    chatId,
    ({ isAbort, isError, message }) => {
      if (isAbort || isError) {
        Deferred.doneUnsafe(
          report,
          Effect.fail(new Error('The subagent stopped before it reported.'))
        )
      } else if (message.parts.some(awaitsUser)) {
        setSubagentStatus(chatId, 'waiting')
      } else if (!lastStep(message).some(isToolUIPart)) {
        // WARN(race): Send the subagent's queue before it reports, or its answer never reaches the parent; the chat view may be closed.
        const [next, ...rest] = chatQueueStore(chatId).get()
        if (next) {
          chatQueueStore(chatId).set(rest)
          void runtime.runPromise(
            messageParts(next.text, next.mentions, next.files).pipe(
              Effect.andThen((parts) =>
                Effect.promise(() => child.sendMessage({ parts, role: 'user' }))
              )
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
  const stopChild = () => {
    chatToolRuns.stop(chatId)
    void child.stop()
    void Effect.runPromise(api.ai.abortStream({ chatId }))
  }
  const abort = () => {
    stopChild()
    Deferred.doneUnsafe(report, Effect.fail(new Error('Stopped by the user.')))
  }
  signal.addEventListener('abort', abort, { once: true })
  void child.sendMessage({
    parts: [{ text: input.task, type: 'text' }],
    role: 'user',
  })

  return yield* Deferred.await(report).pipe(
    Effect.onInterrupt(() => Effect.sync(stopChild)),
    Effect.onExit((exit) =>
      Effect.sync(() => {
        setSubagentStatus(chatId, Exit.isSuccess(exit) ? 'done' : 'failed')
        stopListening()
        signal.removeEventListener('abort', abort)
      })
    )
  )
})
