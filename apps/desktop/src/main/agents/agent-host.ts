import type { AcpEvent } from '@tamery/ai/agent/acp-chunks'
import { createAcpChunks } from '@tamery/ai/agent/acp-chunks'
import type {
  AgentAnswer,
  AgentHostCommand,
} from '@tamery/api-contract/chat/schemas'
import { AGENT_SIGNED_OUT_ERROR } from '@tamery/shared/ai/provider'
import type { UIMessageChunk } from 'ai'
import {
  Cause,
  Context,
  Effect,
  Fiber,
  FiberHandle,
  FiberMap,
  Layer,
  Queue,
  Result,
  Schedule,
  Schema,
  Stream,
} from 'effect'
import { RpcClient } from 'effect/rpc'
import { app } from 'electron'

import { Acp } from './acp'
import { listAgents } from './acp-agents'

type Turn = Extract<typeof AgentHostCommand.Type, { kind: 'turn' }>

const RECONNECT = Schedule.min([
  Schedule.exponential('2 seconds'),
  Schedule.spaced('1 minute'),
])
const MESSAGE_LENGTH = 1000

const loadClient = Effect.promise(() =>
  Promise.all([
    import('@tamery/api-contract/rpcs'),
    import('@tamery/api-contract/chat/schemas'),
    import('@tamery/cli/src/env'),
    import('@tamery/shared/net/ports'),
    import('@tamery/shared/rpc/client'),
  ])
)

const make = Effect.gen(function* makeAgentHost() {
  const acp = yield* Acp
  const hosting = yield* FiberHandle.make()
  let token: string | null = null

  const hold = Effect.fn(function* hold(bearer: string) {
    const [
      { ApiRpcs },
      { AgentChunk },
      { env },
      { RPC_PATH },
      { rpcProtocol },
    ] = yield* loadClient
    const isAgentChunk = Schema.is(AgentChunk)
    const api = yield* RpcClient.make(ApiRpcs).pipe(
      Effect.provide(
        rpcProtocol({
          headers: Effect.succeed({
            Authorization: `Bearer ${bearer}`,
            'x-desktop': 'true',
            'x-desktop-version': app.getVersion(),
          }),
          url: `${env.API_URL}${RPC_PATH}`,
          version: app.getVersion(),
        })
      )
    )
    const turns = yield* FiberMap.make<string>()

    const runTurn = Effect.fn(function* runTurn(turn: Turn) {
      const events = yield* Queue.unbounded<AcpEvent, Cause.Done>()
      const chunks = createAcpChunks()
      let seq = 0
      let answered = false
      let heard = false
      let held: AcpEvent | null = null
      const map = (event: AcpEvent) => {
        const mapped = chunks.map(event)
        answered ||= mapped.length > 0
        return mapped
      }
      const push = (
        list: UIMessageChunk[],
        answer: typeof AgentAnswer.Type | null
      ) => {
        const pushed = { answer, chunks: list.filter(isAgentChunk), seq }
        seq += 1
        return api.PushAgentTurn({ ...pushed, turnId: turn.turnId }).pipe(
          Effect.retry({
            schedule: Schedule.exponential('500 millis'),
            times: 3,
          })
        )
      }
      // WARN(contract): An agent may word its failure as its only text and then fail, so a first text waits for the next update or a clean end: until then the turn can still pass on.
      const toChunks = (batch: readonly AcpEvent[]) =>
        batch.flatMap((event) => {
          if (
            !answered &&
            !held &&
            event.kind === 'update' &&
            event.update.sessionUpdate === 'agent_message_chunk'
          ) {
            held = event
            return []
          }
          const released = held ? map(held) : []
          held = null
          return [...released, ...map(event)]
        })
      const pushing = yield* Queue.takeAll(events).pipe(
        Effect.andThen((batch) => {
          const list = toChunks(batch)
          if (list.length === 0 && heard) {
            return Effect.void
          }
          heard = true
          return push(list, null)
        }),
        Effect.forever,
        Effect.catchIf(Cause.isDone, () => Effect.void),
        Effect.forkChild({ startImmediately: true })
      )
      const reply = yield* acp
        .relay(
          {
            agentId: turn.agentId,
            chatId: turn.chatId,
            fresh: turn.fresh,
            history: turn.history,
            text: turn.text,
          },
          (event) => {
            Queue.offerUnsafe(events, event)
          }
        )
        .pipe(Effect.result)
      yield* Queue.end(events)
      yield* Fiber.join(pushing)
      if (Result.isFailure(reply)) {
        return yield* push([], {
          kind: 'failed',
          message: reply.failure.message.slice(0, MESSAGE_LENGTH),
          status:
            reply.failure.message === AGENT_SIGNED_OUT_ERROR
              ? 'invalid'
              : 'unavailable',
        })
      }
      const answer = reply.success
      if (answer.kind !== 'answered') {
        return yield* push(
          [],
          answer.kind === 'limited'
            ? answer
            : {
                kind: 'failed',
                message: answer.message.slice(0, MESSAGE_LENGTH),
                status: 'unavailable',
              }
        )
      }
      const closing = [...(held ? map(held) : []), ...chunks.end()]
      return yield* push(
        closing,
        answered
          ? answer
          : {
              kind: 'failed',
              message: 'Your agent sent no answer.',
              status: 'unavailable',
            }
      )
    })

    const startTurn = (turn: Turn) =>
      runTurn(turn).pipe(
        Effect.onInterrupt(() => acp.cancel(turn.chatId)),
        Effect.ignore
      )

    yield* api.HostAgents({ agentIds: listAgents().map(({ id }) => id) }).pipe(
      Stream.runForEach((command) => {
        switch (command.kind) {
          case 'turn': {
            return FiberMap.run(turns, command.turnId, startTurn(command))
          }
          case 'stop': {
            return FiberMap.remove(turns, command.turnId)
          }
          default: {
            return Effect.asVoid(acp.answer(command))
          }
        }
      })
    )
  }, Effect.scoped)

  const connect = (bearer: string | null) => {
    token = bearer
    return bearer === null
      ? FiberHandle.clear(hosting)
      : FiberHandle.run(
          hosting,
          hold(bearer).pipe(
            Effect.ignore,
            Effect.repeat(RECONNECT),
            Effect.asVoid
          )
        ).pipe(Effect.asVoid)
  }

  return {
    connect,
    refresh: Effect.suspend(() =>
      token === null ? Effect.void : connect(token)
    ),
  }
})

export class AgentHost extends Context.Service<
  AgentHost,
  Effect.Success<typeof make>
>()('desktop/AgentHost') {
  static readonly layer = Layer.effect(this, make)
}
