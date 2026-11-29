import { connections } from '@tamery/db/schema'
import { decrypt, encrypt } from '@tamery/shared/crypto-node'
import { type } from 'arktype'
import { and, eq, sql } from 'drizzle-orm'
import { Effect } from 'effect'

import {
  EncryptionKeys,
  inEditableWorkspace,
  Workspaces,
} from '~/modules/workspaces'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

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
  .effect(function* moveConnection({ context, errors, input }) {
    const where = eq(connections.id, input.id)
    const db = yield* Db
    const keys = yield* EncryptionKeys
    const workspaces = yield* Workspaces

    const fromWorkspaceId = yield* db.transaction(
      Effect.gen(function* moveUnderLock() {
        // WARN: Locked until the re-encrypted string lands, or a racing edit or move writes under the old key.
        const [found] = yield* db.use((query) =>
          query
            .select({
              connectionString: connections.connectionString,
              workspaceId: connections.workspaceId,
            })
            .from(connections)
            .where(
              and(where, inEditableWorkspace(context.user.id)(connections))
            )
            .for('update')
        )

        if (!found) {
          return yield* Effect.fail(errors.NOT_FOUND())
        }

        if (found.workspaceId === input.workspaceId) {
          return null
        }

        if (!(yield* workspaces.isEditor(context.user.id, input.workspaceId))) {
          return yield* Effect.fail(errors.FORBIDDEN())
        }

        const from = yield* keys.getLocked(found.workspaceId)
        const to = yield* keys.getLocked(input.workspaceId)

        yield* db.use((query) =>
          query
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
        )

        return found.workspaceId
      })
    )

    if (!fromWorkspaceId) {
      return
    }

    const [sourceMembers, targetMembers] = yield* Effect.all(
      [
        workspaces.memberIds(fromWorkspaceId),
        workspaces.memberIds(input.workspaceId),
        workspaces.revokeNonEditorShares(input.workspaceId),
      ],
      { concurrency: 'unbounded' }
    )

    // WARN: A member of both gets only the insert: a delete would wipe the secrets their device keeps.
    yield* Effect.promise(() =>
      Promise.all([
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
    )
  })
