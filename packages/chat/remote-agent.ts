import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import type {
  RemoteAgentAnswer,
  RemoteAgentItem,
  RemoteAgentPrompt,
} from '@tamery/shared/ai/remote-agent'
import {
  isRemoteTextTooLong,
  REMOTE_TEXT_TOO_LONG_ERROR,
} from '@tamery/shared/ai/remote-agent'
import { Deferred, Effect, Stream } from 'effect'

export interface AgentRunner<R = never> {
  cancel: (chatId: string) => Effect.Effect<void>
  /** WARN(contract): True when the agent runs on another computer, which alone answers its asks. */
  isRemote: boolean
  onEvent: (
    listener: (params: { chatId: string; event: AcpEvent }) => void
  ) => () => void
  prompt: (
    prompt: RemoteAgentPrompt
  ) => Effect.Effect<RemoteAgentAnswer, unknown, R>
}

const STOPPED: RemoteAgentAnswer = { kind: 'answered', report: {} }

/** WARN(security): `run` reaches the computer sealed (machine link); this side never answers the agent's asks, that computer decides them. */
export const makeRemoteAgent = <E, R>(
  run: (prompt: RemoteAgentPrompt) => Stream.Stream<RemoteAgentItem, E, R>
): AgentRunner<R> => {
  const listeners = new Set<
    (params: { chatId: string; event: AcpEvent }) => void
  >()
  const stops = new Map<string, Deferred.Deferred<undefined>>()
  return {
    cancel: (chatId) =>
      Effect.suspend(() => {
        const stop = stops.get(chatId)
        return stop ? Deferred.succeed(stop, undefined) : Effect.void
      }).pipe(Effect.asVoid),
    isRemote: true,
    onEvent: (listener) => {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    prompt: Effect.fn(function* prompt(input: RemoteAgentPrompt) {
      // WARN(contract): Longer than the link's schema takes, the call would die encoding it.
      if (isRemoteTextTooLong(input.text)) {
        return { kind: 'failed' as const, message: REMOTE_TEXT_TOO_LONG_ERROR }
      }
      const stop = yield* Deferred.make<undefined>()
      stops.set(input.chatId, stop)
      const answer = yield* run(input).pipe(
        Stream.interruptWhen(Deferred.await(stop)),
        Stream.runFold(
          (): RemoteAgentAnswer | null => null,
          (last, item) => {
            if (item.kind === 'answer') {
              return item.answer
            }
            // WARN(cast): The computer sends ACP's own updates, which the wire carries as records.
            const event = item.event as AcpEvent
            for (const listener of listeners) {
              listener({ chatId: input.chatId, event })
            }
            return last
          }
        ),
        Effect.ensuring(Effect.sync(() => stops.delete(input.chatId)))
      )
      if (answer) {
        return answer
      }
      return (yield* Deferred.isDone(stop))
        ? STOPPED
        : {
            kind: 'failed' as const,
            message:
              'The computer running this agent stopped the answer. Agents there may have been turned off for your other devices.',
          }
    }),
  }
}
