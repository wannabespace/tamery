import { NodeRedis } from '@effect/platform-node'
import { sessions } from '@tamery/db/schema'
import { and, eq, gt } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { sessionActivity } from '~/lib/session-activity'
import { Db } from '~/platform/db'

const make = Effect.gen(function* makeSessions() {
  const db = yield* Db
  const activity = sessionActivity(yield* NodeRedis.NodeRedis)

  return {
    getToken: (userId: string, id: string) =>
      db
        .use((query) =>
          query
            .select({ token: sessions.token })
            .from(sessions)
            .where(and(eq(sessions.id, id), eq(sessions.userId, userId)))
        )
        .pipe(Effect.map(([session]) => session?.token ?? null)),
    // WARN: Not better-auth's /list-sessions: it demands a session younger than freshAge.
    list: Effect.fn(function* list(userId: string, currentId: string) {
      const rows = yield* db.use((query) =>
        query
          .select({
            current: eq(sessions.id, currentId).mapWith(Boolean),
            id: sessions.id,
            ipAddress: sessions.ipAddress,
            updatedAt: sessions.updatedAt,
            userAgent: sessions.userAgent,
          })
          .from(sessions)
          .where(
            and(eq(sessions.userId, userId), gt(sessions.expiresAt, new Date()))
          )
      )
      const lastActivity = yield* Effect.promise(() =>
        activity.read(rows.map(({ id }) => id))
      )

      return rows
        .map(({ ipAddress, updatedAt, ...row }, index) => ({
          ...row,
          ipAddress: lastActivity[index]?.ip ?? ipAddress,
          lastActiveAt: lastActivity[index]?.at ?? updatedAt,
        }))
        .toSorted((a, b) => b.lastActiveAt.getTime() - a.lastActiveAt.getTime())
    }),
  }
})

export class Sessions extends Context.Service<
  Sessions,
  Effect.Success<typeof make>
>()('account/Sessions') {
  static readonly layer = Layer.effect(this, make)
}
