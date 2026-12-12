import type { LinkCommand } from '@tamery/api-contract/machines/schemas'
import { MachineRefusal } from '@tamery/shared/errors/machine'
import type { LinkFrame } from '@tamery/shared/machine-link'
import { makeLinkAnswerer } from '@tamery/shared/machine-link'
import { Effect, FiberMap, Result, Schedule, Schema, Stream } from 'effect'
import { Base64 } from 'effect/encoding'

import { Api } from '../api'

const FRAMES_PER_PUSH = 64
// WARN(sync): The relay refuses a push past `PUSH_LENGTH` in packages/api-contract/machines/schemas.ts.
const PUSH_LENGTH = 1024 * 1024
// WARN(sync): A streamed answer pushes at most this often; with `MAX_TURNS` in desktop agent-host.ts it stays under the `PushMachineRelay` limit.
const BATCH_WITHIN = '250 millis'
const RELINK_AFTER = '1 second'
const PUSH_RETRIES = 3
const RECONNECT = Schedule.min([
  Schedule.exponential('1 second'),
  Schedule.spaced('30 seconds'),
])

const isMachineRefusal = Schema.is(MachineRefusal)

const toPushes = (frames: readonly (typeof LinkFrame.Type)[]) => {
  const pushes: (typeof LinkFrame.Type)[][] = []
  let size = PUSH_LENGTH
  for (const frame of frames) {
    const last = pushes.at(-1)
    if (last && size + frame.data.length <= PUSH_LENGTH) {
      last.push(frame)
      size += frame.data.length
    } else {
      pushes.push([frame])
      size = frame.data.length
    }
  }
  return pushes
}

export const holdLink = Effect.fn(function* holdLink({
  answer,
  id,
  keys,
}: {
  answer: (request: Request, session: string) => Promise<Response>
  id: string
  keys: { publicKey: string; secretKey: string }
}) {
  const api = yield* Api
  const answerLink = makeLinkAnswerer({
    answer,
    keyPair: {
      publicKey: Result.getOrThrow(Base64.decode(keys.publicKey)),
      secretKey: Result.getOrThrow(Base64.decode(keys.secretKey)),
    },
    machineId: id,
  })

  const relay = (
    linkId: string,
    request: Extract<typeof LinkCommand.Type, { kind: 'request' }>['request']
  ) => {
    const push = (
      frames: readonly (typeof LinkFrame.Type)[],
      refused: typeof MachineRefusal.Type | null
    ) =>
      api.rpc
        .PushMachineRelay({
          frames,
          linkId,
          machineId: id,
          refused,
          relayId: request.relayId,
        })
        .pipe(
          Effect.retry({
            schedule: Schedule.exponential('200 millis'),
            times: PUSH_RETRIES,
          })
        )
    if (request.kind === 'later') {
      return push([], 'version').pipe(Effect.ignore)
    }
    // WARN(race): One push at a time, in order, and the answer is read only as fast as pushes land, so nothing piles up in memory.
    return answerLink(request).pipe(
      Stream.groupedWithin(FRAMES_PER_PUSH, BATCH_WITHIN),
      Stream.flatMap((batch) => Stream.fromIterable(toPushes(batch))),
      Stream.runForEach((frames) => push(frames, null)),
      Effect.catchTag('MachineRefused', (refused) =>
        push([], isMachineRefusal(refused.reason) ? refused.reason : 'broken')
      ),
      // WARN(contract): A push that never lands ends the answer at once, not after the relay's idle wait.
      Effect.catch(() => push([], 'broken')),
      Effect.ignore
    )
  }

  const connect = Effect.gen(function* connect() {
    const relays = yield* FiberMap.make<string>()
    let current: string | null = null
    yield* api.rpc.LinkMachine({ id, publicKey: keys.publicKey }).pipe(
      Stream.runForEach((command) => {
        if (command.kind === 'linked') {
          current = command.linkId
          return Effect.void
        }
        if (command.kind === 'cancel') {
          return FiberMap.remove(relays, command.relayId)
        }
        return command.kind === 'later' || current === null
          ? Effect.void
          : FiberMap.run(
              relays,
              command.request.relayId,
              relay(current, command.request),
              { onlyIfMissing: true }
            )
      })
    )
  }).pipe(Effect.scoped)

  return yield* connect.pipe(
    Effect.retry(RECONNECT),
    Effect.repeat(Schedule.spaced(RELINK_AFTER))
  )
})
