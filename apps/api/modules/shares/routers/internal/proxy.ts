import {
  describeConnectionString,
  resourceConnectionString,
} from '@tamery/connection/utils'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect, Schema } from 'effect'

import { EncryptionKeys, inMemberWorkspace } from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { proxySecretMiddleware } from './proxy-secret'

const CONNECTION_COLUMNS = {
  connectionString: true,
  isPasswordExists: true,
  syncType: true,
  workspaceId: true,
} as const

const withUserId = Schema.optionalKey(Schema.Literal(true))

export const proxy = {
  resolveConnectionString: orpc
    .use(proxySecretMiddleware)
    .use(authMiddleware)
    .input(
      Schema.Union([
        Schema.Struct({ resourceId: Schema.String, withUserId }),
        Schema.Struct({ connectionId: Schema.String, withUserId }),
      ])
    )
    .errors({
      FORBIDDEN: {
        message:
          'This connection is not allowed to be used because its secrets or connection string are not stored in the cloud.',
      },
      NOT_FOUND: { message: 'Connection not found' },
    })
    .effect(function* resolveConnectionStringHandler({
      context,
      errors,
      input,
    }) {
      const db = yield* Db
      const owned = { RAW: inMemberWorkspace(context.user.id) }
      const resource =
        'resourceId' in input
          ? yield* db.use((query) =>
              query.query.connectionsResources.findFirst({
                columns: { name: true },
                where: { id: { eq: input.resourceId } },
                with: {
                  connection: { columns: CONNECTION_COLUMNS, where: owned },
                },
              })
            )
          : undefined
      const connection =
        'resourceId' in input
          ? resource?.connection
          : yield* db.use((query) =>
              query.query.connections.findFirst({
                columns: CONNECTION_COLUMNS,
                where: { id: { eq: input.connectionId }, ...owned },
              })
            )
      if (!connection) {
        return yield* Effect.fail(errors.NOT_FOUND())
      }
      const withoutSecrets =
        connection.syncType === SyncType.CloudWithoutSecrets
      const encryptedText = connection.connectionString
      if (!encryptedText || (withoutSecrets && connection.isPasswordExists)) {
        return yield* Effect.fail(errors.FORBIDDEN())
      }

      const encryptionKeys = yield* EncryptionKeys
      const connectionString = yield* encryptionKeys.decrypt({
        encryptedText,
        workspaceId: connection.workspaceId,
      })
      if (
        withoutSecrets &&
        describeConnectionString(connectionString).missingSecrets.length > 0
      ) {
        return yield* Effect.fail(errors.FORBIDDEN())
      }

      const resolved = resource
        ? resourceConnectionString(connectionString, resource.name)
        : connectionString
      // WARN: The API and the proxy deploy separately: a proxy that omits `withUserId` reads the bare string.
      return input.withUserId
        ? { connectionString: resolved, userId: context.user.id }
        : resolved
    }),
}
