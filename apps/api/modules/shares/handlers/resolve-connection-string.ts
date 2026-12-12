import { CurrentSession } from '@tamery/api-contract/context'
import { SharesRpcs } from '@tamery/api-contract/shares'
import {
  describeConnectionString,
  resourceConnectionString,
} from '@tamery/connection/utils'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { Forbidden, NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { EncryptionKeys, inMemberWorkspace } from '~/modules/workspaces'
import { Db } from '~/platform/db'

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

export const resolveConnectionStringHandler = SharesRpcs.toLayerHandler(
  'ResolveConnectionString',
  Effect.gen(function* makeResolveConnectionString() {
    const db = yield* Db
    const encryptionKeys = yield* EncryptionKeys
    return (input) =>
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
        if (!encryptedText || (withoutSecrets && connection.isPasswordExists)) {
          return yield* notStored()
        }
        const connectionString = yield* encryptionKeys.decrypt({
          encryptedText,
          workspaceId: connection.workspaceId,
        })
        if (
          withoutSecrets &&
          describeConnectionString(connectionString).missingSecrets.length > 0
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
      }).pipe(Db.orDie)
  })
)
