import {
  describeConnectionString,
  resourceConnectionString,
} from '@tamery/connection/utils'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import { Effect, Layer, Redacted } from 'effect'

import { safeEqual } from '~/lib/safe-equal'
import { EncryptionKeys, inMemberWorkspace } from '~/modules/workspaces'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import { ShareAccess } from './access'
import { SharesRpcs } from './rpcs'
import { ProxySecret } from './rpcs/resolve-connection-string'
import { Shares } from './shares'

const CONNECTION_COLUMNS = {
  connectionString: true,
  isPasswordExists: true,
  syncType: true,
  workspaceId: true,
} as const

const notStored = () =>
  new Forbidden({
    message:
      'This connection is not allowed to be used because its secrets or connection string are not stored in the cloud.',
  })

const proxySecret = Layer.effect(
  ProxySecret,
  Effect.gen(function* makeProxySecret() {
    const { PROXY_SHARED_SECRET } = yield* ApiConfig
    return (effect) =>
      Effect.gen(function* checkProxySecret() {
        const { headers } = yield* RequestInfo
        if (
          !safeEqual(
            headers.get('x-proxy-token') ?? '',
            Redacted.value(PROXY_SHARED_SECRET)
          )
        ) {
          return yield* new Forbidden({ message: 'Invalid proxy token' })
        }
        return yield* effect
      })
  })
)

export const sharesHandlers = Layer.mergeAll(
  SharesRpcs.toLayer(
    Effect.gen(function* makeSharesHandlers() {
      const access = yield* ShareAccess
      const db = yield* Db
      const encryptionKeys = yield* EncryptionKeys
      const shares = yield* Shares

      return SharesRpcs.of({
        ListShares: () =>
          Effect.andThen(CurrentSession, ({ user }) => shares.list(user.id)),
        RemoveShare: ({ id }) =>
          Effect.andThen(CurrentSession, ({ user }) =>
            Effect.asVoid(shares.remove(user.id, id))
          ),
        ReportShare: ({ failing, id }) =>
          Effect.asVoid(shares.setFailing(id, failing)),
        ResolveConnectionString: (input) =>
          Effect.gen(function* resolveConnectionString() {
            const { user } = yield* CurrentSession
            const owned = { RAW: inMemberWorkspace(user.id) }
            const resource =
              'resourceId' in input
                ? yield* db.query.connectionsResources.findFirst({
                    columns: { name: true },
                    where: { id: { eq: input.resourceId } },
                    with: {
                      connection: { columns: CONNECTION_COLUMNS, where: owned },
                    },
                  })
                : undefined
            const connection =
              'resourceId' in input
                ? resource?.connection
                : yield* db.query.connections.findFirst({
                    columns: CONNECTION_COLUMNS,
                    where: { id: { eq: input.connectionId }, ...owned },
                  })
            if (!connection) {
              return yield* new NotFound({ message: 'Connection not found' })
            }
            const withoutSecrets =
              connection.syncType === SyncType.CloudWithoutSecrets
            const encryptedText = connection.connectionString
            if (
              !encryptedText ||
              (withoutSecrets && connection.isPasswordExists)
            ) {
              return yield* notStored()
            }
            const connectionString = yield* encryptionKeys.decrypt({
              encryptedText,
              workspaceId: connection.workspaceId,
            })
            if (
              withoutSecrets &&
              describeConnectionString(connectionString).missingSecrets.length >
                0
            ) {
              return yield* notStored()
            }
            const resolved = resource
              ? resourceConnectionString(connectionString, resource.name)
              : connectionString
            // WARN(contract): The API and the proxy deploy separately, so a proxy that omits `withUserId` must still get the bare string.
            return input.withUserId
              ? { connectionString: resolved, userId: user.id }
              : resolved
          }),
        ResolveShare: (input) => access.resolve(input),
        SaveShare: (input) =>
          Effect.andThen(CurrentSession, ({ user }) =>
            shares.save(user.id, input)
          ),
      })
    })
  ),
  proxySecret
)
