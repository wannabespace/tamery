import { NodeRedis } from '@effect/platform-node'
import { RedisPublisher } from '@orpc/publisher/redis'
import { redisSubscriber } from '@tamery/ai/redis-subscriber'
import { Context, Effect, Layer } from 'effect'

const make = Effect.gen(function* makePublisher() {
  const { client } = yield* NodeRedis.NodeRedis
  const root = new RedisPublisher<Record<string, object>>(client, {
    subscriber: yield* redisSubscriber,
  })
  return <T extends object>(prefix: string) =>
    root.prefix(prefix) as RedisPublisher<Record<string, T>>
})

export class Publisher extends Context.Service<
  Publisher,
  Effect.Success<typeof make>
>()('platform/Publisher') {
  static readonly layer = Layer.effect(this, make)
}
