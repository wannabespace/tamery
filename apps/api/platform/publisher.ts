import { NodeRedis } from '@effect/platform-node'
import { redisSubscriber } from '@tamery/ai/redis-subscriber'
import { runInBackground } from '@tamery/shared/background'
import { Output } from '@tamery/shared/rpc'
import { Context, Effect, Layer, Option, Queue, Schema, Stream } from 'effect'

const codec = Schema.toCodecJson(Output<object>())
const encode = Schema.encodeSync(codec)
const decode = Schema.decodeUnknownOption(Schema.fromJsonString(codec))

// WARN(race): A subscriber that stops reading keeps only the newest events, so a stalled stream cannot grow memory until it closes.
const SUBSCRIBER_BUFFER = 1024

const connected = async (client: {
  isOpen: boolean
  connect: () => Promise<unknown>
}) => {
  if (!client.isOpen) {
    await client.connect()
  }
}

const make = Effect.gen(function* makePublisher() {
  const { client } = yield* NodeRedis.NodeRedis
  const subscriber = yield* redisSubscriber
  return <T extends object>(prefix: string) => ({
    // WARN(race): Callers never await a publish: a bare rejection exits Bun, and an awaited one hangs the write while Redis is down.
    publish: (event: string, payload: T) =>
      runInBackground(
        connected(client).then(() =>
          client.publish(`${prefix}${event}`, JSON.stringify(encode(payload)))
        )
      ),
    subscribe: Effect.fn('Publisher.subscribe')(function* subscribe(
      event: string
    ) {
      const channel = `${prefix}${event}`
      const queue = yield* Queue.sliding<T>(SUBSCRIBER_BUFFER)
      const context = yield* Effect.context<never>()
      // WARN(engine): Runs inside the shared Redis subscriber, where a throw would break every other channel's delivery.
      const listener = (message: string) => {
        const payload = decode(message)
        if (Option.isSome(payload)) {
          Queue.offerUnsafe(queue, payload.value as T)
          return
        }
        Effect.runForkWith(context)(
          Effect.logError('Unreadable publisher message').pipe(
            Effect.annotateLogs({ channel })
          )
        )
      }
      yield* Effect.acquireRelease(
        Effect.promise(async () => {
          await connected(subscriber)
          await subscriber.subscribe(channel, listener)
        }),
        () => Effect.promise(() => subscriber.unsubscribe(channel, listener))
      )
      return Stream.fromQueue(queue)
    }),
  })
})

export class Publisher extends Context.Service<
  Publisher,
  Effect.Success<typeof make>
>()('platform/Publisher') {
  static readonly layer = Layer.effect(this, make)
}
