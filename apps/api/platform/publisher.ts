import { NodeRedis } from '@effect/platform-node'
import { RedisPublisher } from '@orpc/publisher/redis'
import { redisSubscriber } from '@tamery/ai/redis-subscriber'
import { runInBackground } from '@tamery/shared/background'
import { Context, Effect, Layer } from 'effect'

const make = Effect.gen(function* makePublisher() {
  const { client } = yield* NodeRedis.NodeRedis
  const root = new RedisPublisher<Record<string, object>>(client, {
    subscriber: yield* redisSubscriber,
  })
  return <T extends object>(prefix: string) => {
    const scoped = root.prefix(prefix) as RedisPublisher<Record<string, T>>
    const publish = scoped.publish.bind(scoped)
    // WARN(race): Callers never await a publish: a bare rejection exits Bun, and an awaited one hangs the write while Redis is down.
    scoped.publish = (event, payload) =>
      runInBackground(publish(event, payload))
    return scoped
  }
})

export class Publisher extends Context.Service<
  Publisher,
  Effect.Success<typeof make>
>()('platform/Publisher') {
  static readonly layer = Layer.effect(this, make)
}
