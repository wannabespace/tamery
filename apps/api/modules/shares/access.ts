import { normalizeIP } from '@better-auth/core/utils/ip'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { resourceConnectionString } from '@tamery/connection/utils'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from '@tamery/shared/errors/shares'
import { Context, Effect, Layer } from 'effect'

import { env } from '~/env'
import { safeEqual } from '~/lib/safe-equal'
import { EncryptionKeys, Workspaces } from '~/modules/workspaces'
import { Db } from '~/platform/db'
import { Redis } from '~/platform/redis'

const PASSWORD_WINDOW_MS = 10 * 60 * 1000

const make = Effect.gen(function* makeShareAccess() {
  const db = yield* Db
  const redis = yield* Redis
  const workspaces = yield* Workspaces
  const keys = yield* EncryptionKeys
  const passwordAttempts = {
    byClient: new RedisRateLimiter(redis, {
      maxRequests: 10,
      prefix: 'share-password:client:',
      window: PASSWORD_WINDOW_MS,
    }),
    byShare: new RedisRateLimiter(redis, {
      maxRequests: 1000,
      prefix: 'share-password:share:',
      window: PASSWORD_WINDOW_MS,
    }),
  }

  return {
    resolve: Effect.fn(function* resolve(input: {
      id: string
      token: string | null
      unlock: { client: string; password: string } | null
    }) {
      const share = yield* db.use((query) =>
        query.query.shares.findFirst({
          columns: { connectionResourceId: false },
          where: { id: { eq: input.id } },
          with: {
            connectionResource: {
              columns: { name: true },
              with: {
                connection: {
                  columns: {
                    connectionString: true,
                    syncType: true,
                    type: true,
                    workspaceId: true,
                  },
                },
              },
            },
          },
        })
      )
      const connection = share?.connectionResource.connection

      if (
        !share ||
        !connection?.connectionString ||
        connection.syncType !== SyncType.Cloud ||
        (share.expiresAt && share.expiresAt <= new Date()) ||
        // WARN: Revoking a demoted author's shares can race their creation, so every read re-checks the role.
        !(yield* workspaces.isEditor(share.userId, connection.workspaceId))
      ) {
        return yield* Effect.fail(new ShareNotFound())
      }

      // WARN: Signed over the hash, so a password change turns away viewers who unlocked with the old one.
      const token = share.passwordHash
        ? new Bun.CryptoHasher('sha256', env.BETTER_AUTH_SECRET)
            .update(`share-unlock:${share.id}:${share.passwordHash}`)
            .digest('hex')
        : null
      const unlocked =
        token === null ||
        (input.token !== null && safeEqual(input.token, token))

      if (!unlocked && share.passwordHash) {
        const { passwordHash } = share
        const { unlock } = input
        if (!unlock) {
          return yield* Effect.fail(new ShareLocked())
        }
        const byClient = yield* Effect.promise(() =>
          passwordAttempts.byClient.limit(
            `${share.id}:${normalizeIP(unlock.client)}`
          )
        )
        if (!byClient.success) {
          return yield* Effect.fail(new TooManyPasswordAttempts())
        }
        const byShare = yield* Effect.promise(() =>
          passwordAttempts.byShare.limit(share.id)
        )
        if (!byShare.success) {
          return yield* Effect.fail(new TooManyPasswordAttempts())
        }
        if (
          !(yield* Effect.promise(() =>
            Bun.password.verify(unlock.password, passwordHash)
          ))
        ) {
          return yield* Effect.fail(new WrongSharePassword())
        }
      }

      const {
        connectionResource,
        passwordHash: _passwordHash,
        userId: _userId,
        ...rest
      } = share
      const connectionString = yield* keys.decrypt({
        encryptedText: connection.connectionString,
        workspaceId: connection.workspaceId,
      })

      return {
        ...rest,
        connectionString: resourceConnectionString(
          connectionString,
          connectionResource.name
        ),
        dialect: getDialect(connection.type),
        token,
      }
    }),
  }
})

export class ShareAccess extends Context.Service<
  ShareAccess,
  Effect.Success<typeof make>
>()('shares/ShareAccess') {
  static readonly layer = Layer.effect(this, make)
}
