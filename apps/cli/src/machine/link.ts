import fs from 'node:fs'

import type { LinkFrame, LinkRequest } from '@tamery/shared/machine-link'
import { createLinkAnswerer, machineLink } from '@tamery/shared/machine-link'
import {
  Effect,
  Fiber,
  FiberMap,
  Queue,
  Result,
  Schedule,
  Schema,
  Stream,
} from 'effect'

import { Api } from '../api'
import { configFiles } from '../config-files'

const FRAMES_PER_PUSH = 64
const RELINK_AFTER = '1 second'
const RECONNECT = Schedule.min([
  Schedule.exponential('1 second'),
  Schedule.spaced('30 seconds'),
])

const decodeKeys = Schema.decodeUnknownSync(
  Schema.fromJsonString(
    Schema.Struct({ publicKey: Schema.String, secretKey: Schema.String })
  )
)

export const linkKeys = {
  get: () => {
    if (!fs.existsSync(configFiles.linkKey)) {
      const created = machineLink.keyPair()
      configFiles.create(
        configFiles.linkKey,
        JSON.stringify({
          publicKey: machineLink.encodeKey(created.publicKey),
          secretKey: machineLink.encodeKey(created.secretKey),
        })
      )
    }
    const saved = decodeKeys(fs.readFileSync(configFiles.linkKey, 'utf-8'))
    return {
      publicKey: machineLink.decodeKey(saved.publicKey),
      secretKey: machineLink.decodeKey(saved.secretKey),
    }
  },
}

export const holdLink = Effect.fn(function* holdLink({
  answer,
  id,
  keys,
}: {
  answer: (request: Request) => Promise<Response>
  id: string
  keys: ReturnType<typeof linkKeys.get>
}) {
  const api = yield* Api
  const answerer = createLinkAnswerer({ answer, keyPair: keys })
  const relays = yield* FiberMap.make<string>()

  const relay = (request: LinkRequest) => {
    const push = (frames: LinkFrame[], refused = false) =>
      api.rpc.PushMachineRelay({ frames, refused, relayId: request.relayId })
    return Effect.gen(function* answerRelay() {
      const frames = yield* Queue.unbounded<LinkFrame>()
      // WARN(race): One push at a time, in order: the browser takes the answer only once every frame up to the last arrived.
      const sender = yield* Effect.forkScoped(
        Queue.takeBetween(frames, 1, FRAMES_PER_PUSH).pipe(
          Effect.tap((batch) => push(batch)),
          Effect.repeat({ until: (batch) => batch.some(({ end }) => end) })
        )
      )
      const answered = yield* Effect.tryPromise((signal) =>
        answerer(
          request,
          (frame) => {
            Queue.offerUnsafe(frames, frame)
            return Promise.resolve()
          },
          signal
        )
      ).pipe(Effect.result)
      if (Result.isFailure(answered)) {
        yield* Fiber.interrupt(sender)
        return yield* push([], true)
      }
      yield* Fiber.join(sender)
    }).pipe(Effect.scoped, Effect.ignore)
  }

  return yield* api.rpc
    .LinkMachine({ id, publicKey: machineLink.encodeKey(keys.publicKey) })
    .pipe(
      Stream.runForEach((command) =>
        command.kind === 'cancel'
          ? FiberMap.remove(relays, command.relayId)
          : FiberMap.run(
              relays,
              command.request.relayId,
              relay(command.request)
            )
      ),
      Effect.retry(RECONNECT),
      Effect.repeat(Schedule.spaced(RELINK_AFTER))
    )
})
