import { NodeRedis } from '@effect/platform-node'
import { silently } from '@tamery/shared/utils'
import { Result } from 'better-result'
import { Context, Effect, Layer } from 'effect'
import { z } from 'zod'

const TTL_SECONDS = 60 * 60 * 24 * 30

const activityKey = (sessionId: string) => `session-activity:${sessionId}`

const activitySchema = z.object({ at: z.number(), ip: z.string().nullable() })

const make = Effect.gen(function* makeSessionActivity() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  return {
    read: async (sessionIds: string[]) => {
      if (sessionIds.length === 0) {
        return []
      }
      const values = await redis.mGet(sessionIds.map(activityKey))
      return values.map((value) => {
        const activity = activitySchema.safeParse(
          value === null
            ? null
            : Result.try(() => JSON.parse(value)).unwrapOr(null)
        )
        return activity.success
          ? { at: new Date(activity.data.at), ip: activity.data.ip }
          : null
      })
    },
    touch: (sessionId: string, ip: string | null) =>
      silently(() =>
        redis.setEx(
          activityKey(sessionId),
          TTL_SECONDS,
          JSON.stringify({ at: Date.now(), ip })
        )
      ),
  }
})

export class SessionActivity extends Context.Service<
  SessionActivity,
  Effect.Success<typeof make>
>()('lib/SessionActivity') {
  static readonly layer = Layer.effect(this, make)
}
