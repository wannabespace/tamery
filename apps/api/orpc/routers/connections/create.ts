import { db } from '@tamery/db'
import { connections, connectionsInsertSchema } from '@tamery/db/schema'
import { type } from 'arktype'

import { encryptConnectionString } from '~/lib/connection-string'
import { workspaceEncryptionKey } from '~/lib/encryption-key'
import {
  ensureDefaultWorkspace,
  isWorkspaceEditor,
  publishToWorkspace,
} from '~/lib/workspace'
import { authMiddleware, orpc } from '~/orpc'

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
  .handler(async ({ context, errors, input }) => {
    if (
      input.workspaceId &&
      !(await isWorkspaceEditor(context.user.id, input.workspaceId))
    ) {
      throw errors.FORBIDDEN()
    }

    const workspaceId =
      input.workspaceId ?? (await ensureDefaultWorkspace(context.user.id))

    const [inserted] = await db.transaction(async (tx) =>
      tx
        .insert(connections)
        .values({
          ...input,
          connectionString: encryptConnectionString({
            connectionString: input.connectionString,
            secret: await workspaceEncryptionKey.getLocked(tx, workspaceId),
            syncType: input.syncType,
          }),
          userId: context.user.id,
          workspaceId,
        })
        .onConflictDoNothing()
        .returning(syncedColumns)
    )

    if (inserted) {
      await publishToWorkspace(publisher, workspaceId, {
        type: 'insert',
        value: inserted,
      })
    }
    return inserted
  })
