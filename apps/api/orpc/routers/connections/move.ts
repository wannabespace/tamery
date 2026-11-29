import { db } from '@tamery/db'
import { connections } from '@tamery/db/schema'
import { decrypt, encrypt } from '@tamery/shared/crypto-node'
import { type } from 'arktype'
import { and, eq, sql } from 'drizzle-orm'

import { workspaceEncryptionKey } from '~/lib/encryption-key'
import {
  inEditableWorkspace,
  isWorkspaceEditor,
  revokeNonEditorShares,
  workspaceMemberIds,
} from '~/lib/workspace'
import { authMiddleware, orpc } from '~/orpc'

import { publishConnections } from './events'

export const move = orpc
  .use(authMiddleware)
  .input(type({ id: 'string.uuid.v7', workspaceId: 'string.uuid.v7' }))
  .errors({
    FORBIDDEN: {
      message: 'You can only move a connection to a workspace you can edit.',
    },
    NOT_FOUND: { message: 'Connection not found' },
  })
  .handler(async ({ context, errors, input }) => {
    const where = eq(connections.id, input.id)

    const fromWorkspaceId = await db.transaction(async (tx) => {
      // WARN: Locked until the re-encrypted string lands, or a racing edit or move writes under the old key.
      const [found] = await tx
        .select({
          connectionString: connections.connectionString,
          workspaceId: connections.workspaceId,
        })
        .from(connections)
        .where(and(where, inEditableWorkspace(context.user.id)(connections)))
        .for('update')

      if (!found) {
        throw errors.NOT_FOUND()
      }

      if (found.workspaceId === input.workspaceId) {
        return null
      }

      if (!(await isWorkspaceEditor(context.user.id, input.workspaceId))) {
        throw errors.FORBIDDEN()
      }

      const from = await workspaceEncryptionKey.getLocked(tx, found.workspaceId)
      const to = await workspaceEncryptionKey.getLocked(tx, input.workspaceId)

      await tx
        .update(connections)
        .set({
          connectionString:
            found.connectionString &&
            encrypt({
              secret: to,
              text: decrypt({
                encryptedText: found.connectionString,
                secret: from,
              }),
            }),
          workspaceId: input.workspaceId,
        })
        .where(where)

      return found.workspaceId
    })

    if (!fromWorkspaceId) {
      return
    }

    const [sourceMembers, targetMembers] = await Promise.all([
      workspaceMemberIds(fromWorkspaceId),
      workspaceMemberIds(input.workspaceId),
      revokeNonEditorShares(input.workspaceId),
    ])

    // WARN: A member of both gets only the insert: a delete would wipe the secrets their device keeps.
    await Promise.all([
      publishConnections({
        type: 'delete',
        userIds: sourceMembers.filter((id) => !targetMembers.includes(id)),
        where,
      }),
      // WARN: Scoped to the target: a later move may already have taken the row on.
      publishConnections({
        type: 'insert',
        userIds: targetMembers,
        where: sql`${where} and ${eq(connections.workspaceId, input.workspaceId)}`,
      }),
    ])
  })
