import { NodeRedis } from '@effect/platform-node'
import { silently } from '@tamery/shared/utils'
import { Context, Effect, Layer, Option, Schema } from 'effect'

const TTL_SECONDS = 60 * 60 * 24 * 30

const activityKey = (sessionId: string) => `session-activity:${sessionId}`

const decodeActivity = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ at: Schema.Finite, ip: Schema.NullOr(Schema.String) })
  )
)

const make = Effect.gen(function* makeSessionActivity() {
  const { client: redis } = yield* NodeRedis.NodeRedis
  return {
    read: async (sessionIds: string[]) => {
      if (sessionIds.length === 0) {
        return []
      }
      const values = await redis.mGet(sessionIds.map(activityKey))
      return values.map((value) =>
        decodeActivity(value).pipe(
          Option.map(({ at, ip }) => ({ at: new Date(at), ip })),
          Option.getOrNull
        )
      )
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
