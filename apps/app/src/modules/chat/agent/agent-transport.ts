import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage, FailedProvider } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { isAgentSignedOut } from '@tamery/shared/ai/provider'
import { AiProviderUnreachable } from '@tamery/shared/errors/ai'
import { noop } from '@tamery/shared/utils'
import type { UIMessageChunk } from 'ai'
import { Effect, Result, Stream } from 'effect'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import { runtime } from '~/core/runtime/runtime'

import { chatProviderPinsValue } from '../stores'
import { createAcpChunks } from './acp-chunks'

interface AgentProvider {
  agentId: string
  id: string
  name: string
}

export type FailedAgent = FailedProvider & { status: AiProviderStatus }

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
}): Effect.Effect<void, never, ApiClient> =>
  Effect.andThen(ApiClient, (api) =>
    api.SaveAgentTurn({
      ...turn,
      aiTitle: !chatProviderPinsValue.get()[turn.chatId],
      providerId: provider.id,
    })
  ).pipe(
    Effect.catchCause(() =>
      Effect.sync(() =>
        toast.error(`Tamery could not save ${provider.name}’s answer.`, {
          action: {
            label: 'Retry',
            onClick: () =>
              runtime.runPromise(saveAgentAnswer({ ...turn, provider })),
          },
          duration: Infinity,
        })
      )
    ),
    Effect.asVoid
  )

// WARN(contract): Only Claude Code's adapter reports plan limits, as of its last answer, so a limit an agent hits first reads as not answering.
const failureStatus = Effect.fn(function* failureStatus(
  agentId: string,
  failure: unknown
) {
  if (isAgentSignedOut(failure)) {
    return 'invalid' as const
  }
  const limits = yield* Effect.tryPromise(
    async () => (await window.electron?.acp.limits(agentId)) ?? {}
  ).pipe(Effect.orElseSucceed(() => ({})))
  return Object.values(limits).some(({ utilization }) => utilization >= 1)
    ? ('limited' as const)
    : ('unavailable' as const)
})

// WARN(race): The desktop app holds a cancelled chat until its agent acknowledges; a prompt sent sooner fails as "another window".
const cancels = new Map<string, Promise<unknown>>()

// WARN(contract): A failure before the agent's first word hands the turn to `fallBack`; one after it shows as the error, so an answer never mixes two providers.
export const sendToAgent = Effect.fn(function* sendToAgent({
  abortSignal,
  failedProviders,
  fallBack,
  fresh,
  message,
  ...turn
}: AgentTurn & {
  abortSignal: AbortSignal | undefined
  failedProviders: FailedAgent[]
  fallBack: (
    failure: unknown,
    failed: FailedAgent
  ) => Effect.Effect<ReadableStream<UIMessageChunk>, unknown, ApiClient>
  fresh: boolean
  message: AppUIMessage
}) {
  const { provider } = turn
  const answering = {
    id: provider.id,
    kind: 'agent' as const,
    name: provider.name,
  }
  const acp = window.electron?.acp
  if (!acp) {
    return yield* fallBack(
      new AiProviderUnreachable({
        message: 'This window cannot start agents.',
      }),
      {
        ...answering,
        status: 'unavailable',
      }
    )
  }
  const chunks = createAcpChunks()
  let live = true
  let answered = false
  let stopListening: (() => void) | null = null
  const stop = () => {
    if (live) {
      live = false
      stopListening?.()
      cancels.set(turn.chatId, acp.cancel(turn.chatId).catch(noop))
    }
  }
  return new ReadableStream<UIMessageChunk>({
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
              failedProviders,
              provider: answering,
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
      const fellBack = Effect.fn(function* fellBack(failure: unknown) {
        stopListening?.()
        const next = yield* fallBack(failure, {
          ...answering,
          status: yield* failureStatus(provider.agentId, failure),
        })
        posthog.capture('ai_provider_fell_back', { from: 'agent' })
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
        yield* Effect.promise(
          () => cancels.get(turn.chatId) ?? Promise.resolve()
        )
        yield* Effect.andThen(ApiClient, (api) =>
          api.SaveAgentTurn({
            chatId: turn.chatId,
            connectionResourceId: turn.connectionResourceId,
            messages: [message],
            providerId: provider.id,
          })
        )
        posthog.capture('acp_chat_prompt_sent')
        yield* Effect.raceFirst(
          Effect.tryPromise({
            catch: (error) => error,
            try: () =>
              acp.prompt({
                agentId: provider.agentId,
                chatId: turn.chatId,
                fresh,
                text: textFromMessage(message),
              }),
          }),
          Effect.sleep(CHAT_LIMITS.firstWordMs).pipe(
            Effect.andThen(() => {
              if (answered) {
                return Effect.never
              }
              stopListening?.()
              cancels.set(turn.chatId, acp.cancel(turn.chatId).catch(noop))
              return Effect.fail(
                new AiProviderUnreachable({
                  message: `${provider.name} sent nothing in time.`,
                })
              )
            })
          )
        )
        if (!answered) {
          return yield* Effect.fail(
            new AiProviderUnreachable({
              message: `${provider.name} sent no answer.`,
            })
          )
        }
        push([
          ...chunks.end(),
          { type: 'finish-step' },
          { messageMetadata: { finishedAt: Date.now() }, type: 'finish' },
        ])
        if (live) {
          controller.close()
        }
      })
      return runtime.runPromise(
        Effect.gen(function* run() {
          const spoke = yield* Effect.result(answer)
          if (Result.isSuccess(spoke) || !live) {
            return
          }
          const outcome = answered
            ? spoke
            : yield* Effect.result(fellBack(spoke.failure))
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
})
