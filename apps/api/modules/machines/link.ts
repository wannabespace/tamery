import { NodeRedis } from '@effect/platform-node'
import { LinkCommand, LinkPush } from '@tamery/api-contract/machines/schemas'
import { NotFound, TooManyRequests } from '@tamery/shared/errors/http'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { machineIdSchema } from '@tamery/shared/machine'
import type { LinkRequest } from '@tamery/shared/machine-link'
import {
  Context,
  Effect,
  flow,
  Layer,
  Option,
  Schedule,
  Schema,
  Stream,
} from 'effect'
import { SecureRandom } from 'effect/crypto'

import { Publisher } from '~/platform/publisher'

import { Machines } from './machines'

const LINK_SECONDS = 60
const RENEW_EVERY = '20 seconds'
const IDLE = '45 seconds'
const RELAY_LENGTH = 64 * 1024 * 1024
const RELAYS_PER_USER = 16
const RENEW = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('set', KEYS[1], ARGV[1], 'EX', ARGV[2]) return 1 end return 0`
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('del', KEYS[1]) end return 0`

const linkKey = (machineId: string) => `machine-link:${machineId}`

const relayKey = (relayId: string) => `machine-relay:${relayId}`

const replyKey = (userId: string, relayId: string) => `${userId}:${relayId}`

const Presence = Schema.Struct({
  linkId: Schema.String,
  publicKey: Schema.String,
  userId: Schema.String,
})

const decodePresence = flow(
  Schema.decodeUnknownOption(Schema.fromJsonString(Presence)),
  Option.getOrNull
)

const make = Effect.gen(function* makeMachineLinks() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  const machines = yield* Machines
  const commands = yield* Publisher.channel(
    'publisher:machine-link',
    Schema.Struct({ command: LinkCommand, linkId: Schema.String })
  )
  const replies = yield* Publisher.channel('publisher:machine-relay', LinkPush)
  const activeRelays = new Map<string, number>()

  // WARN(security): A link answers only its own account, whatever machine id another account asks for.
  const presence = (userId: string, machineId: string) =>
    Effect.promise(() => redis.get(linkKey(machineId))).pipe(
      Effect.map((value) => {
        const link = value === null ? null : decodePresence(value)
        return link?.userId === userId ? link : null
      })
    )

  const holdKey = (key: string, value: string) =>
    Effect.promise(() =>
      redis.eval(RENEW, { arguments: [value, `${LINK_SECONDS}`], keys: [key] })
    ).pipe(
      Effect.repeat({
        schedule: Schedule.spaced(RENEW_EVERY),
        while: (renewed) => renewed === 1,
      })
    )

  const releaseKey = (key: string, value: string) =>
    Effect.promise(() =>
      redis.eval(RELEASE, { arguments: [value], keys: [key] })
    )

  const setKey = (key: string, value: string) =>
    Effect.promise(() =>
      redis.set(key, value, {
        expiration: { type: 'EX', value: LINK_SECONDS },
      })
    )

  const claimRelay = (userId: string) =>
    Effect.acquireRelease(
      Effect.suspend(() => {
        const active = activeRelays.get(userId) ?? 0
        if (active >= RELAYS_PER_USER) {
          return Effect.fail(new TooManyRequests({ reset: Date.now() }))
        }
        activeRelays.set(userId, active + 1)
        return Effect.void
      }),
      () =>
        Effect.sync(() => {
          const active = (activeRelays.get(userId) ?? 1) - 1
          if (active === 0) {
            activeRelays.delete(userId)
          } else {
            activeRelays.set(userId, active)
          }
        })
    )

  return {
    key: (userId: string, machineId: string) =>
      presence(userId, machineId).pipe(
        Effect.map((link) => link && { publicKey: link.publicKey })
      ),
    link: (userId: string, machine: { id: string; publicKey: string }) =>
      Stream.unwrap(
        Effect.gen(function* link() {
          if (
            !(yield* machines.canRunOn(
              userId,
              machineIdSchema.parse(machine.id)
            ))
          ) {
            return yield* new NotFound({
              message: 'This machine is not registered to your account.',
            })
          }
          const linkId = SecureRandom.uuidV7Unsafe()
          const value = JSON.stringify({
            linkId,
            publicKey: machine.publicKey,
            userId,
          })
          const incoming = yield* commands.listen(machine.id)
          yield* setKey(linkKey(machine.id), value)
          yield* Effect.addFinalizer(() =>
            releaseKey(linkKey(machine.id), value)
          )
          // WARN(race): Only the newest link of a machine answers, so a request reaching two copies of it never runs twice; a displaced one ends.
          const linked: typeof LinkCommand.Type = { kind: 'linked', linkId }
          return Stream.make(linked).pipe(
            Stream.concat(
              incoming.pipe(
                Stream.filter((addressed) => addressed.linkId === linkId),
                Stream.map(({ command }) => command)
              )
            ),
            Stream.interruptWhen(holdKey(linkKey(machine.id), value))
          )
        })
      ),
    push: Effect.fn(function* push(
      userId: string,
      input: typeof LinkPush.Type & {
        linkId: string
        machineId: string
        relayId: string
      }
    ) {
      const [link, relay] = yield* Effect.promise(() =>
        redis.mGet([linkKey(input.machineId), relayKey(input.relayId)])
      )
      const current = link ? decodePresence(link) : null
      // WARN(security): Only the machine's current link pushes, and only into an exchange still waiting on it, or any session of the account floods every replica.
      if (
        current?.userId !== userId ||
        current.linkId !== input.linkId ||
        relay !== `${userId}:${input.machineId}`
      ) {
        return
      }
      yield* replies.publish(replyKey(userId, input.relayId), {
        frames: input.frames,
        refused: input.refused,
      })
    }),
    relay: (
      userId: string,
      machineId: string,
      request: typeof LinkRequest.Type
    ) =>
      Stream.unwrap(
        Effect.gen(function* relay() {
          yield* claimRelay(userId)
          const link = yield* presence(userId, machineId)
          if (!link) {
            return yield* new MachineOffline()
          }
          const answers = yield* replies.listen(
            replyKey(userId, request.relayId)
          )
          const waiting = `${userId}:${machineId}`
          yield* setKey(relayKey(request.relayId), waiting)
          yield* Effect.addFinalizer(() =>
            releaseKey(relayKey(request.relayId), waiting)
          )
          yield* Effect.forkScoped(holdKey(relayKey(request.relayId), waiting))
          const send = (command: typeof LinkCommand.Type) =>
            commands.publish(machineId, { command, linkId: link.linkId })
          const received = new Set<number>()
          let lastSeq: number | null = null
          let length = 0
          const isComplete = () => lastSeq !== null && received.size > lastSeq
          yield* Effect.addFinalizer(() =>
            isComplete()
              ? Effect.void
              : send({ kind: 'cancel', relayId: request.relayId })
          )
          yield* send({ kind: 'request', request })
          const unlinked = presence(userId, machineId).pipe(
            Effect.repeat({
              schedule: Schedule.spaced(RENEW_EVERY),
              until: (current) => current?.linkId !== link.linkId,
            }),
            Effect.andThen(Effect.fail(new MachineOffline()))
          )
          // WARN(race): Frames may arrive out of order or twice, so the answer ends once each distinct frame up to the last one came, not at the last one.
          const take = (push: typeof LinkPush.Type) => {
            if (push.refused) {
              return Effect.fail(MachineRefused.of(push.refused))
            }
            const fresh = push.frames.filter((frame) => {
              const isNew = !received.has(frame.seq)
              received.add(frame.seq)
              length += isNew ? frame.data.length : 0
              lastSeq = isNew && frame.end ? frame.seq : lastSeq
              return isNew
            })
            return length > RELAY_LENGTH
              ? Effect.fail(MachineRefused.of('broken'))
              : Effect.succeed({ complete: isComplete(), frames: fresh })
          }
          return answers.pipe(
            Stream.mapEffect(take),
            Stream.takeUntil(({ complete }) => complete),
            Stream.flatMap(({ frames }) => Stream.fromIterable(frames)),
            Stream.timeoutOrElse({
              duration: IDLE,
              orElse: () => Stream.fail(new MachineOffline()),
            }),
            Stream.interruptWhen(unlinked)
          )
        })
      ),
  }
})

export class MachineLinks extends Context.Service<
  MachineLinks,
  Effect.Success<typeof make>
>()('machines/MachineLinks') {
  static readonly layer = Layer.effect(this, make)
}
