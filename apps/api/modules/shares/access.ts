import { normalizeIP } from '@better-auth/core/utils/ip'
import { resourceConnectionString } from '@tamery/connection/utils'
import type { shares } from '@tamery/db/schema'
import type { Dialect } from '@tamery/shared/enums/connection-type'
import { getDialect } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ShareLocked,
  ShareNotFound,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from '@tamery/shared/errors/shares'
import { Context, Effect, Layer, Redacted } from 'effect'
import { RateLimiter } from 'effect/persistence'

import { EncryptionKeys, Workspaces } from '~/modules/workspaces'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { safeEqual } from '~/platform/safe-equal'

// WARN(engine): Named so the rpc contract stops at it: the inferred relational row nests too deep for `bun check`.
export interface ResolvedShare extends Omit<
  typeof shares.$inferSelect,
  'connectionResourceId' | 'passwordHash' | 'userId'
> {
  connectionString: string
  dialect: Dialect
  token: string | null
}

const make = Effect.gen(function* makeShareAccess() {
  const db = yield* Db
  const config = yield* ApiConfig
  const limiter = yield* RateLimiter.RateLimiter
  const workspaces = yield* Workspaces
  const keys = yield* EncryptionKeys
  const countPasswordAttempt = (key: string, limit: number) =>
    limiter.consume({ key, limit, window: '10 minutes' }).pipe(
      Effect.catchReason(
        'RateLimiterError',
        'RateLimitExceeded',
        () => Effect.fail(new TooManyPasswordAttempts()),
        (reason) => Effect.die(reason)
      )
    )

  return {
    resolve: Effect.fn(function* resolve(input: {
      id: string
      token: string | null
      unlock: { client: string; password: string } | null
    }) {
      const share = yield* db.query.shares.findFirst({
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
      const connection = share?.connectionResource.connection

      if (
        !share ||
        !connection?.connectionString ||
        connection.syncType !== SyncType.Cloud ||
        (share.expiresAt && share.expiresAt <= new Date()) ||
        // WARN(race): Revoking a demoted author's shares can race their creation, so every read re-checks the role.
        !(yield* workspaces.isEditor(share.userId, connection.workspaceId))
      ) {
        return yield* Effect.fail(new ShareNotFound())
      }

      // WARN(security): Signed over the hash, so a password change turns away viewers who unlocked with the old one.
      const token = share.passwordHash
        ? new Bun.CryptoHasher(
            'sha256',
            Redacted.value(config.BETTER_AUTH_SECRET)
          )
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
        yield* countPasswordAttempt(
          `share-password:client:${share.id}:${normalizeIP(unlock.client)}`,
          10
        )
        yield* countPasswordAttempt(`share-password:share:${share.id}`, 1000)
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

      const resolved: ResolvedShare = {
        ...rest,
        connectionString: resourceConnectionString(
          connectionString,
          connectionResource.name
        ),
        dialect: getDialect(connection.type),
        token,
      }
      return resolved
    }),
  }
})

export class ShareAccess extends Context.Service<
  ShareAccess,
  Effect.Success<typeof make>
>()('shares/ShareAccess') {
  static readonly layer = Layer.effect(this, make)
}
