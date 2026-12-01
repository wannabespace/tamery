import type { AppUIMessage } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { UIMessageChunk } from 'ai'
import { Effect, Result, Stream } from 'effect'
import { toast } from 'sonner'

import { orpc } from '~/lib/orpc'
import { posthog } from '~/lib/posthog'

import { createAcpChunks } from './acp-chunks'

export interface AgentProvider {
  agentId: string
  id: string
  name: string
}

interface AgentTurn {
  chatId: string
  connectionResourceId: string
  provider: AgentProvider
}

export const saveAgentAnswer = ({
  provider,
  ...turn
}: Omit<AgentTurn, 'provider'> & {
  messages: AppUIMessage[]
  provider: Pick<AgentProvider, 'id' | 'name'>
}): Effect.Effect<void> =>
  Effect.tryPromise(() =>
    orpc.chats.saveAgentTurn.call(
      { ...turn, providerId: provider.id },
      { context: { silent: true } }
    )
  ).pipe(
    Effect.asVoid,
    Effect.catch(() =>
      Effect.sync(() => {
        toast.error(`Tamery could not save ${provider.name}’s answer.`, {
          action: {
            label: 'Retry',
            onClick: () =>
              Effect.runPromise(saveAgentAnswer({ ...turn, provider })),
          },
          duration: Infinity,
        })
      })
    )
  )

const attempt = <A>(evaluate: () => Promise<A>) =>
  Effect.tryPromise({ catch: (error) => error, try: evaluate })

// WARN: A failure before the agent's first word hands the turn to `fallBack`; one after it shows as the error, so an answer never mixes two providers.
export const sendToAgent = ({
  abortSignal,
  fallBack,
  fresh,
  message,
  ...turn
}: AgentTurn & {
  abortSignal: AbortSignal | undefined
  fallBack: () => Effect.Effect<ReadableStream<UIMessageChunk>, unknown>
  fresh: boolean
  message: AppUIMessage
}): Effect.Effect<ReadableStream<UIMessageChunk>, unknown> => {
  const acp = window.electron?.acp
  if (!acp) {
    return fallBack()
  }
  const { provider } = turn
  const chunks = createAcpChunks()
  let live = true
  let answered = false
  let stopListening: (() => void) | null = null
  const stop = () => {
    if (live) {
      live = false
      stopListening?.()
      void acp.cancel(turn.chatId)
    }
  }
  return Effect.succeed(
    new ReadableStream<UIMessageChunk>({
      cancel: stop,
      start: (controller) => {
        const push = (list: UIMessageChunk[]) => {
          if (!live || list.length === 0) {
            return
          }
          if (!answered) {
            answered = true
            controller.enqueue({
              messageMetadata: {
                provider: {
                  id: provider.id,
                  kind: 'agent',
                  name: provider.name,
                },
                startedAt: Date.now(),
              },
              type: 'start',
            })
            controller.enqueue({ type: 'start-step' })
          }
          for (const chunk of list) {
            controller.enqueue(chunk)
          }
        }
        stopListening = acp.onEvent((event) => {
          if (event.chatId === turn.chatId) {
            push(chunks.map(event.event))
          }
        })
        abortSignal?.addEventListener('abort', stop, { once: true })
        const fellBack = Effect.gen(function* fellBack() {
          stopListening?.()
          posthog.capture('ai_provider_fell_back', { from: 'agent' })
          const next = yield* fallBack()
          yield* Stream.fromReadableStream({
            evaluate: () => next,
            onError: (error) => error,
          }).pipe(
            Stream.runForEach((chunk) =>
              Effect.sync(() => controller.enqueue(chunk))
            )
          )
          controller.close()
        })
        const answer = Effect.gen(function* answer() {
          yield* attempt(() =>
            orpc.chats.saveAgentTurn.call({
              chatId: turn.chatId,
              connectionResourceId: turn.connectionResourceId,
              messages: [message],
              providerId: provider.id,
            })
          )
          posthog.capture('acp_chat_prompt_sent')
          yield* attempt(() =>
            acp.prompt({
              agentId: provider.agentId,
              chatId: turn.chatId,
              fresh,
              text: textFromMessage(message),
            })
          )
          push([
            ...chunks.end(),
            { type: 'finish-step' },
            { messageMetadata: { finishedAt: Date.now() }, type: 'finish' },
          ])
          if (live) {
            controller.close()
          }
        })
        return Effect.runPromise(
          Effect.gen(function* run() {
            const spoke = yield* Effect.result(answer)
            if (Result.isSuccess(spoke) || !live) {
              return
            }
            const outcome = answered ? spoke : yield* Effect.result(fellBack)
            if (Result.isFailure(outcome)) {
              controller.error(outcome.failure)
            }
          }).pipe(
            Effect.ensuring(
              Effect.sync(() => {
                live = false
                stopListening?.()
                abortSignal?.removeEventListener('abort', stop)
              })
            )
          )
        )
      },
    })
  )
}
