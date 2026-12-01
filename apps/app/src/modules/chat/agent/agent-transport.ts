import type { AppUIMessage, ChatAgent } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { UIMessageChunk } from 'ai'
import { Cause, Effect } from 'effect'
import { toast } from 'sonner'

import { api } from '~/lib/api'
import { posthog } from '~/lib/posthog'

import { createAcpChunks } from './acp-chunks'

interface AgentTurn {
  agent: ChatAgent
  chatId: string
  connectionResourceId: string
}

export const saveAgentAnswer = (
  turn: AgentTurn & { messages: AppUIMessage[] }
): Effect.Effect<void> =>
  api.chats.saveAgentTurn(turn, { context: { silent: true } }).pipe(
    Effect.catchCause(() =>
      Effect.sync(() =>
        toast.error(`Tamery could not save ${turn.agent.name}’s answer.`, {
          action: {
            label: 'Retry',
            onClick: () => Effect.runPromise(saveAgentAnswer(turn)),
          },
          duration: Infinity,
        })
      )
    ),
    Effect.asVoid
  )

export const sendToAgent = Effect.fn(function* sendToAgent({
  abortSignal,
  fresh,
  message,
  ...turn
}: AgentTurn & {
  abortSignal: AbortSignal | undefined
  fresh: boolean
  message: AppUIMessage
}) {
  const acp = window.electron?.acp
  if (!acp) {
    return yield* Effect.fail(
      new Error(`${turn.agent.name} runs only in the desktop app.`)
    )
  }
  yield* api.chats.saveAgentTurn({ ...turn, messages: [message] })
  posthog.capture('acp_chat_prompt_sent')
  const chunks = createAcpChunks()
  let live = true
  let stopListening: (() => void) | null = null
  const stop = () => {
    if (live) {
      live = false
      stopListening?.()
      void acp.cancel(turn.chatId)
    }
  }
  return new ReadableStream<UIMessageChunk>({
    cancel: stop,
    start: (controller) => {
      const push = (list: UIMessageChunk[]) => {
        if (live) {
          for (const chunk of list) {
            controller.enqueue(chunk)
          }
        }
      }
      push([
        { messageMetadata: { startedAt: Date.now() }, type: 'start' },
        { type: 'start-step' },
      ])
      const stopEvents = acp.onEvent((event) => {
        if (event.chatId === turn.chatId) {
          push(chunks.map(event.event))
        }
      })
      stopListening = stopEvents
      abortSignal?.addEventListener('abort', stop, { once: true })
      return Effect.runPromise(
        Effect.promise(() =>
          acp.prompt({
            agentId: turn.agent.id,
            chatId: turn.chatId,
            fresh,
            text: textFromMessage(message),
          })
        ).pipe(
          Effect.andThen(() =>
            Effect.sync(() => {
              push([
                ...chunks.end(),
                { type: 'finish-step' },
                { messageMetadata: { finishedAt: Date.now() }, type: 'finish' },
              ])
              if (live) {
                controller.close()
              }
            })
          ),
          Effect.catchCause((cause) =>
            Effect.sync(() => {
              if (live) {
                controller.error(Cause.squash(cause))
              }
            })
          ),
          Effect.ensuring(
            Effect.sync(() => {
              live = false
              stopEvents()
              abortSignal?.removeEventListener('abort', stop)
            })
          )
        )
      )
    },
  })
})
