import { NodeRedis } from '@effect/platform-node'
import { Effect } from 'effect'

/** WARN: Pub/Sub takes the connection over, so subscriptions need a duplicate of the command client. */
export const redisSubscriber = Effect.gen(function* redisSubscriber() {
  const { client } = yield* NodeRedis.NodeRedis
  const runSync = Effect.runSyncWith(yield* Effect.context<never>())
  return yield* Effect.acquireRelease(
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
})
