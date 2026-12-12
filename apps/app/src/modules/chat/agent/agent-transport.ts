import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import { createAcpChunks } from '@tamery/ai/agent/acp-chunks'
import { CHAT_LIMITS } from '@tamery/ai/limits'
import type { AppUIMessage, FailedProvider } from '@tamery/ai/message'
import { textFromMessage } from '@tamery/ai/message'
import type { ResumeOf } from '@tamery/chat/instance'
import type { AgentRunner } from '@tamery/chat/remote-agent'
import type { AiProviderStatus } from '@tamery/shared/ai/provider'
import { isAgentSignedOut, isTurnRefused } from '@tamery/shared/ai/provider'
import { noop } from '@tamery/shared/utils'
import type { UIMessageChunk } from 'ai'
import { Effect, Predicate, Result, Stream } from 'effect'
import { createStore } from 'seitu'
import { toast } from 'sonner'

import { posthog } from '~/core/analytics/posthog'
import { ApiClient } from '~/core/api/api'
import type { AppServices } from '~/core/runtime/runtime'
import { runtime } from '~/core/runtime/runtime'

import { playChatSound } from '../sounds/sounds'
import { chatProviderPinsValue } from '../stores'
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
export const getResetsAt = (agentId: string) =>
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

/** WARN(security): Asks of an agent on another computer, which only that computer answers; the card here shows no Allow. */
export const remoteAsks = createStore<ReadonlySet<string>>(new Set())

export const localAgent = (): AgentRunner | null => {
  const acp = window.electron?.acp
  return acp
    ? {
        cancel: (chatId) =>
          Effect.promise(() => acp.cancel(chatId).catch(noop)),
        isRemote: false,
        onEvent: acp.onEvent,
        prompt: (prompt) =>
          Effect.tryPromise({
            catch: (error) => error,
            try: () => acp.prompt(prompt),
          }),
      }
    : null
}

// WARN(contract): `fallBack` only before the first word, so no answer mixes providers, and never on a plan limit: going on elsewhere may cost money.
export const sendToAgent = ({
  abortSignal,
  failedProviders,
  fallBack,
  fresh,
  history,
  message,
  resumeOf,
  runner,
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
  resumeOf: ResumeOf | undefined
  runner: AgentRunner<AppServices>
}) =>
  Effect.sync(() => {
    const { provider } = turn
    const answering = {
      id: provider.id,
      kind: 'agent' as const,
      name: provider.name,
    }
    const cancel = () =>
      cancels.set(turn.chatId, runtime.runPromise(runner.cancel(turn.chatId)))
    const chunks = createAcpChunks()
    const startedAt = Date.now()
    let live = true
    let answered = false
    let isHeard = false
    let stopListening: (() => void) | null = null
    const stop = () => {
      if (live) {
        live = false
        stopListening?.()
        cancel()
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
        let held: AcpEvent | null = null
        const release = () => {
          if (held) {
            push(chunks.map(held))
            held = null
          }
        }
        stopListening = runner.onEvent(({ chatId, event }) => {
          if (chatId !== turn.chatId) {
            return
          }
          isHeard = true
          if (event.kind === 'permission') {
            if (runner.isRemote) {
              remoteAsks.set((asks) => new Set([...asks, event.id]))
            }
            Effect.runFork(playChatSound('warning'))
          }
          // WARN(contract): An agent may word its failure as its only text and then fail, so a first text waits for the next update or a clean end: until then the turn can still pass on.
          if (
            !answered &&
            !held &&
            event.kind === 'update' &&
            event.update.sessionUpdate === 'agent_message_chunk'
          ) {
            held = event
            return
          }
          release()
          push(chunks.map(event))
        })
        const onAbort = () => {
          release()
          stop()
        }
        abortSignal?.addEventListener('abort', onAbort, { once: true })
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
              resumeOf,
            })
          )
          if (!live) {
            return
          }
          posthog.capture('acp_chat_prompt_sent', { remote: runner.isRemote })
          const reply = yield* Effect.raceFirst(
            runner.prompt({
              agentId: provider.agentId,
              chatId: turn.chatId,
              fresh,
              history,
              text: textFromMessage(message),
            }),
            Effect.sleep(CHAT_LIMITS.firstWordMs).pipe(
              Effect.andThen(() => {
                if (isHeard) {
                  return Effect.never
                }
                stopListening?.()
                cancel()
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
                agentId: provider.agentId,
                message: `${provider.name} hit its limit.`,
                providerId: provider.id,
                resetsAt: reply.resetsAt,
              })
            )
          }
          release()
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
            // WARN(race): A refused turn (chat answering elsewhere or gone on, computer full, message too long) is sent again by the user, never the next provider.
            const isBusy =
              isTurnRefused(failure) || Predicate.isTagged(failure, 'Conflict')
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
                abortSignal?.removeEventListener('abort', onAbort)
              })
            )
          )
        )
      },
    })
  })
