import { NodeRedis } from '@effect/platform-node'
import { LinkCommand, LinkPush } from '@tamery/api-contract/machines/schemas'
import type { LinkRequest } from '@tamery/api-contract/machines/schemas'
import { NotFound } from '@tamery/shared/errors/http'
import { MachineOffline, MachineRefused } from '@tamery/shared/errors/machine'
import { machineIdSchema } from '@tamery/shared/machine'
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
const RELEASE = `if redis.call('get', KEYS[1]) == ARGV[1] then redis.call('del', KEYS[1]) end return 0`

const linkKey = (machineId: string) => `machine-link:${machineId}`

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

  // WARN(security): A link answers only its own account, whatever machine id another account asks for.
  const presence = (userId: string, machineId: string) =>
    Effect.promise(() => redis.get(linkKey(machineId))).pipe(
      Effect.map((value) => {
        const link = value === null ? null : decodePresence(value)
        return link?.userId === userId ? link : null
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
          const announce = Effect.promise(() =>
            redis.set(linkKey(machine.id), value, {
              expiration: { type: 'EX', value: LINK_SECONDS },
            })
          )
          const incoming = yield* commands.listen(machine.id)
          yield* announce
          yield* Effect.addFinalizer(() =>
            Effect.promise(() =>
              redis.eval(RELEASE, {
                arguments: [value],
                keys: [linkKey(machine.id)],
              })
            )
          )
          yield* Effect.forkScoped(
            Effect.repeat(announce, Schedule.spaced(RENEW_EVERY))
          )
          // WARN(race): Only the newest link of a machine answers, or a request reaching two copies of it would run twice.
          return incoming.pipe(
            Stream.filter((addressed) => addressed.linkId === linkId),
            Stream.map(({ command }) => command)
          )
        })
      ),
    push: (userId: string, relayId: string, push: typeof LinkPush.Type) =>
      replies.publish(replyKey(userId, relayId), push),
    relay: (
      userId: string,
      machineId: string,
      request: typeof LinkRequest.Type
    ) =>
      Stream.unwrap(
        Effect.gen(function* relay() {
          const link = yield* presence(userId, machineId)
          if (!link) {
            return yield* new MachineOffline()
          }
          const answers = yield* replies.listen(
            replyKey(userId, request.relayId)
          )
          const send = (command: typeof LinkCommand.Type) =>
            commands.publish(machineId, { command, linkId: link.linkId })
          let lastSeq: number | null = null
          let received = 0
          yield* Effect.addFinalizer(() =>
            lastSeq !== null && received > lastSeq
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
          return answers.pipe(
            Stream.mapEffect((push) =>
              push.refused
                ? Effect.fail(new MachineRefused())
                : Effect.succeed(push.frames)
            ),
            Stream.flattenIterable,
            // WARN(race): Frames may arrive out of order, so the answer ends once every frame up to the last one came, not at the last one.
            Stream.takeUntil((frame) => {
              received += 1
              if (frame.end) {
                lastSeq = frame.seq
              }
              return lastSeq !== null && received > lastSeq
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
