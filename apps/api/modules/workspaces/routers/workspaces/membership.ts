import { connections, workspaces as workspacesTable } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { publishConnections } from '~/orpc/routers/connections/events'

import { Workspaces } from '../../workspaces'
import { publisher } from './events'

export const syncMembership = Effect.fn(function* syncMembership(
  userId: string,
  workspaceId: string
) {
  const workspaces = yield* Workspaces
  const [[row]] = yield* Effect.all(
    [
      workspaces.rows(userId, eq(workspacesTable.id, workspaceId)),
      workspaces.revokeNonEditorShares(workspaceId),
    ],
    { concurrency: 'unbounded' }
  )
  const inWorkspace = eq(connections.workspaceId, workspaceId)

  if (!row) {
    yield* Effect.promise(() =>
      publishConnections({
        type: 'delete',
        userIds: [userId],
        where: inWorkspace,
      })
    )
    yield* Effect.promise(() =>
      publisher.publish(userId, { key: workspaceId, type: 'delete' })
    )
    return
  }

  yield* Effect.promise(() =>
    publisher.publish(userId, { type: 'insert', value: row })
  )
  yield* Effect.promise(() =>
    publishConnections({
      type: 'insert',
      userIds: [userId],
      where: inWorkspace,
    })
  )
})
