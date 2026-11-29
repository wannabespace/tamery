import { connections, connectionsUpdateSchema } from '@tamery/db/schema'
import { decrypt } from '@tamery/shared/crypto-node'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { encryptConnectionString } from '~/lib/connection-string'
import {
  EncryptionKeys,
  inEditableWorkspace,
  Workspaces,
} from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { publisher, syncedColumns } from './events'

export const update = orpc
  .use(authMiddleware)
  .input(
    connectionsUpdateSchema
      .omit('createdAt', 'updatedAt', 'userId', 'workspaceId', 'syncType')
      .merge(connectionsUpdateSchema.pick('id').required())
  )
  .errors({
    NOT_FOUND: { message: 'Connection not found' },
  })
  .effect(function* updateConnection({ context, errors, input }) {
    const { id, ...changes } = input
    const db = yield* Db
    const keys = yield* EncryptionKeys

    const [connection] = yield* db.transaction(
      Effect.gen(function* updateUnderLock() {
        // WARN: Locked until the write lands, or a racing move leaves this string under the old workspace's key.
        const [found] = yield* db.use((query) =>
          query
            .select()
            .from(connections)
            .where(
              and(
                eq(connections.id, id),
                inEditableWorkspace(context.user.id)(connections)
              )
            )
            .for('update')
        )

        if (!found) {
          return yield* Effect.fail(errors.NOT_FOUND())
        }

        const secret = yield* keys.getLocked(found.workspaceId)

        const connectionString =
          changes.connectionString ??
          (found.connectionString &&
            decrypt({ encryptedText: found.connectionString, secret }))

        return yield* db.use((query) =>
          query
            .update(connections)
            .set({
              ...changes,
              connectionString: encryptConnectionString({
                connectionString,
                secret,
                syncType: found.syncType,
              }),
            })
            .where(eq(connections.id, id))
            .returning(syncedColumns)
        )
      })
    )

    if (!connection) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const workspaces = yield* Workspaces
    yield* workspaces.publish(publisher, connection.workspaceId, {
      type: 'update',
      value: connection,
    })
    return connection
  })
