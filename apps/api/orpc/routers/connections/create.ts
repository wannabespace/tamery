import { connections, connectionsInsertSchema } from '@tamery/db/schema'
import { type } from 'arktype'
import { Effect } from 'effect'

import { encryptConnectionString } from '~/lib/connection-string'
import { EncryptionKeys, Workspaces } from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { publisher, syncedColumns } from './events'

export const create = orpc
  .use(authMiddleware)
  .input(
    connectionsInsertSchema
      .omit('userId', 'workspaceId', 'updatedAt')
      .merge(type({ id: 'string.uuid.v7', 'workspaceId?': 'string | null' }))
  )
  .errors({
    FORBIDDEN: {
      message: 'Only editors can add connections to this workspace.',
    },
  })
  .effect(function* createConnection({ context, errors, input }) {
    const workspaces = yield* Workspaces

    if (
      input.workspaceId &&
      !(yield* workspaces.isEditor(context.user.id, input.workspaceId))
    ) {
      return yield* Effect.fail(errors.FORBIDDEN())
    }

    const workspaceId =
      input.workspaceId ?? (yield* workspaces.ensureDefault(context.user.id))

    const db = yield* Db
    const keys = yield* EncryptionKeys
    const [inserted] = yield* db.transaction(
      keys.getLocked(workspaceId).pipe(
        Effect.andThen((secret) =>
          db.use((query) =>
            query
              .insert(connections)
              .values({
                ...input,
                connectionString: encryptConnectionString({
                  connectionString: input.connectionString,
                  secret,
                  syncType: input.syncType,
                }),
                userId: context.user.id,
                workspaceId,
              })
              .onConflictDoNothing()
              .returning(syncedColumns)
          )
        )
      )
    )

    if (inserted) {
      yield* workspaces.publish(publisher, workspaceId, {
        type: 'insert',
        value: inserted,
      })
    }
    return inserted
  })
