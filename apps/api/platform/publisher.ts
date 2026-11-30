import { NodeRedis } from '@effect/platform-node'
import { RedisPublisher } from '@orpc/publisher/redis'
import { Context, Effect, Layer } from 'effect'

const make = Effect.gen(function* makePublisher() {
  const { client } = yield* NodeRedis.NodeRedis
  const runSync = Effect.runSyncWith(yield* Effect.context<never>())
  const subscriber = yield* Effect.acquireRelease(
    Effect.sync(() =>
      client
        .duplicate()
        .on('error', (cause) =>
          runSync(Effect.logWarning('Redis subscriber error', cause))
        )
    ),
    (connection) =>
      Effect.promise(async () => {
        if (connection.isOpen) {
          await connection.close()
        }
      })
  )

  return <T extends object>(prefix: string) =>
    new RedisPublisher<Record<string, T>>(client, { prefix, subscriber })
})

export class Publisher extends Context.Service<
  Publisher,
  Effect.Success<typeof make>
>()('platform/Publisher') {
  static readonly layer = Layer.effect(this, make)
}
