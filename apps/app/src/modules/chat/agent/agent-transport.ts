import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage, FailedProvider } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { isAgentBusy, isAgentSignedOut } from '@tamery/shared/ai/provider'
import { noop } from '@tamery/shared/utils'
import type { UIMessageChunk } from 'ai'
import { Effect, Predicate, Result, Stream } from 'effect'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import { runtime } from '~/core/runtime/runtime'

import { chatProviderPinsValue } from '../stores'
import { createAcpChunks } from './acp-chunks'
import { AgentLimited, AgentUnanswered } from './errors'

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

const LIMITS_TIME = '20 seconds'
const RECORD_TIME = '5 seconds'

// WARN(contract): Codex tells no reset with its refusal, so its own status is asked; every reached limit must reset.
const getResetsAt = (agentId: string) =>
  Effect.tryPromise(
    async () => (await window.electron?.acp.refreshLimits(agentId)) ?? []
  ).pipe(
    Effect.timeout(LIMITS_TIME),
    Effect.map((limits) => {
      const resets = limits.flatMap(({ resetsAt, used }) =>
        used >= 100 && resetsAt !== null ? resetsAt : []
      )
      return resets.length > 0 ? Math.max(...resets) : null
    }),
    Effect.orElseSucceed(() => null)
  )

const getFailureStatus = (failure: unknown): AiProviderStatus => {
  if (Predicate.isTagged(failure, 'AgentLimited')) {
    return 'limited'
  }
  return isAgentSignedOut(failure) ? 'invalid' : 'unavailable'
}

const recordFailure = (failure: {
  id: string
  startedAt: number
  status: AiProviderStatus
}) =>
  Effect.andThen(ApiClient, (api) => api.RecordAgentFailure(failure)).pipe(
    Effect.timeout(RECORD_TIME),
    Effect.ignore
  )

// WARN(race): The desktop app holds a cancelled chat until its agent acknowledges; a prompt sent sooner fails as "another window".
const cancels = new Map<string, Promise<unknown>>()

// WARN(contract): `fallBack` only before the first word, so no answer mixes providers, and never on a plan limit: going on elsewhere may cost money.
export const sendToAgent = Effect.fn(function* sendToAgent({
  abortSignal,
  failedProviders,
  fallBack,
  fresh,
  history,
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
  history: string | null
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
    return yield* Effect.die('This window cannot start agents.')
  }
  const chunks = createAcpChunks()
  const startedAt = Date.now()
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
      const fellBack = Effect.fn(function* fellBack(
        failure: unknown,
        status: AiProviderStatus
      ) {
        stopListening?.()
        const next = yield* fallBack(failure, { ...answering, status })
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
        const reply = yield* Effect.raceFirst(
          Effect.tryPromise({
            catch: (error) => error,
            try: () =>
              acp.prompt({
                agentId: provider.agentId,
                chatId: turn.chatId,
                fresh,
                history,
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
                new AgentUnanswered({
                  message: `${provider.name} sent nothing in time.`,
                })
              )
            })
          )
        )
        if (reply.kind === 'failed') {
          return yield* Effect.fail(
            new AgentUnanswered({ message: reply.message })
          )
        }
        if (reply.kind === 'limited') {
          return yield* Effect.fail(
            new AgentLimited({
              message: `${provider.name} hit its limit.`,
              providerId: provider.id,
              resetsAt:
                reply.resetsAt ?? (yield* getResetsAt(provider.agentId)),
            })
          )
        }
        if (!answered) {
          return yield* Effect.fail(
            new AgentUnanswered({
              message: `${provider.name} sent no answer.`,
            })
          )
        }
        push([
          ...chunks.end(),
          { type: 'finish-step' },
          {
            messageMetadata: { agent: reply.report, finishedAt: Date.now() },
            type: 'finish',
          },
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
          const { failure } = spoke
          const status = getFailureStatus(failure)
          const isBusy = isAgentBusy(failure)
          if (!isBusy) {
            // WARN(race): Before the error, whose partial answer is saved as a success: the later status wins.
            yield* recordFailure({ id: provider.id, startedAt, status })
          }
          const outcome =
            answered || isBusy || status === 'limited'
              ? spoke
              : yield* Effect.result(fellBack(failure, status))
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
