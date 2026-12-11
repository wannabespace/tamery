import { NodeRedis } from '@effect/platform-node'
import {
  AgentHostCommand,
  AgentTurnPush,
} from '@tamery/api-contract/chat/schemas'
import { Context, Effect, Layer, Schedule, Schema, Stream } from 'effect'
import { SecureRandom } from 'effect/crypto'

import { Publisher } from '~/platform/publisher'

const HOST_SECONDS = 60
const RENEW_EVERY = '20 seconds'
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('del', KEYS[1]) end return 0`

const hostKey = (userId: string, agentId: string) =>
  `agent-host:${userId}:${agentId}`

const pushKey = (userId: string, turnId: string) => `${userId}:${turnId}`

export type AgentPush = typeof AgentTurnPush.Type

type Turn = Omit<
  Extract<typeof AgentHostCommand.Type, { kind: 'turn' }>,
  'kind'
>

const OFFLINE: AgentPush = {
  answer: {
    kind: 'failed',
    message: 'Your computer went offline.',
    status: 'unavailable',
  },
  chunks: [],
  seq: -1,
}

// WARN(race): Pushes publish detached and may land out of order, so each waits for every lower `seq`.
const inOrder = Stream.mapAccum(
  () => ({ next: 0, waiting: new Map<number, AgentPush>() }),
  (state, push: AgentPush) => {
    state.waiting.set(push.seq, push)
    const ready: AgentPush[] = []
    for (
      let next = state.waiting.get(state.next);
      next;
      next = state.waiting.get(state.next)
    ) {
      ready.push(next)
      state.waiting.delete(state.next)
      state.next += 1
    }
    return [state, ready]
  }
)

const make = Effect.gen(function* makeAgentHosts() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const commands = yield* Publisher.channel(
    'publisher:agent-hosts',
    Schema.Struct({
      command: AgentHostCommand,
      hostId: Schema.NullOr(Schema.String),
    })
  )
  const pushes = yield* Publisher.channel(
    'publisher:agent-turns',
    AgentTurnPush
  )

  const findHost = (userId: string, agentId: string) =>
    Effect.promise(() => redis.get(hostKey(userId, agentId)))

  return {
    answer: (userId: string, answer: { approved: boolean; id: string }) =>
      commands.publish(userId, {
        command: { ...answer, kind: 'answer' },
        hostId: null,
      }),
    // WARN(security): Keyed by the signed-in account, so a computer hosts and reaches only its own account's agents.
    host: (userId: string, agentIds: readonly string[]) =>
      Stream.unwrap(
        Effect.gen(function* host() {
          const hostId = SecureRandom.uuidV7Unsafe()
          const keys = agentIds.map((agentId) => hostKey(userId, agentId))
          const announce = Effect.forEach(
            keys,
            (key) =>
              Effect.promise(() =>
                redis.set(key, hostId, {
                  expiration: { type: 'EX', value: HOST_SECONDS },
                })
              ),
            { discard: true }
          )
          const incoming = yield* commands.listen(userId)
          yield* announce
          yield* Effect.addFinalizer(() =>
            Effect.forEach(
              keys,
              (key) =>
                Effect.promise(() =>
                  redis.eval(RELEASE, { arguments: [hostId], keys: [key] })
                ),
              { discard: true }
            )
          )
          yield* Effect.forkScoped(
            Effect.repeat(announce, Schedule.spaced(RENEW_EVERY))
          )
          // WARN(race): Only the newest host of an agent takes its turns, or a turn reaching two copies of the app would run twice.
          return incoming.pipe(
            Stream.filter(
              ({ command, ...addressed }) =>
                command.kind !== 'turn' || addressed.hostId === hostId
            ),
            Stream.map(({ command }) => command)
          )
        })
      ),
    online: (userId: string, agentIds: readonly string[]) =>
      agentIds.length === 0
        ? Effect.succeed([])
        : Effect.promise(() =>
            redis.mGet(agentIds.map((agentId) => hostKey(userId, agentId)))
          ).pipe(
            Effect.map((hosts) =>
              agentIds.filter((_agentId, index) => hosts[index] !== null)
            )
          ),
    push: (userId: string, turnId: string, push: AgentPush) =>
      pushes.publish(pushKey(userId, turnId), push),
    /** WARN(contract): Null when no computer hosts the agent; leaving the stream before its answer stops the turn on the computer. */
    relay: Effect.fn(function* relay(userId: string, turn: Turn) {
      const hostId = yield* findHost(userId, turn.agentId)
      if (hostId === null) {
        return null
      }
      const send = (command: typeof AgentHostCommand.Type) =>
        commands.publish(userId, { command, hostId })
      return Stream.unwrap(
        Effect.gen(function* relayTurn() {
          const answers = yield* pushes.listen(pushKey(userId, turn.turnId))
          let answered = false
          yield* Effect.addFinalizer(() =>
            answered ? Effect.void : send({ kind: 'stop', turnId: turn.turnId })
          )
          yield* send({ ...turn, kind: 'turn' })
          const gone = findHost(userId, turn.agentId).pipe(
            Effect.repeat({
              schedule: Schedule.spaced(RENEW_EVERY),
              until: (current) => current !== hostId,
            }),
            Effect.as(OFFLINE)
          )
          return answers.pipe(
            inOrder,
            Stream.merge(Stream.fromEffect(gone), { haltStrategy: 'left' }),
            Stream.takeUntil((push) => push.answer !== null),
            Stream.tap((push) =>
              Effect.sync(() => {
                answered = push.answer !== null && push !== OFFLINE
              })
            )
          )
        })
      )
    }),
  }
})

export class AgentHosts extends Context.Service<
  AgentHosts,
  Effect.Success<typeof make>
>()('chat/AgentHosts') {
  static readonly layer = Layer.effect(this, make)
}
