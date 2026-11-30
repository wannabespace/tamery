import { connections, workspaces as workspacesTable } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections'

import { Workspaces } from '../../workspaces'
import { publisher } from './events'

export const syncMembership = Effect.fn(function* syncMembership(
  userId: string,
  workspaceId: string
) {
  const workspaces = yield* Workspaces
  const connectionsService = yield* Connections
  const events = yield* publisher
  const [[row]] = yield* Effect.all(
    [
      workspaces.rows(userId, eq(workspacesTable.id, workspaceId)),
      workspaces.revokeNonEditorShares(workspaceId),
    ],
    { concurrency: 'unbounded' }
  )
  const inWorkspace = eq(connections.workspaceId, workspaceId)

  if (!row) {
    yield* connectionsService.publish({
      type: 'delete',
      userIds: [userId],
      where: inWorkspace,
    })
    yield* workspaces.publishToUsers(
      events,
      [userId],
      [{ key: workspaceId, type: 'delete' }]
    )
    return
  }

  yield* workspaces.publishToUsers(
    events,
    [userId],
    [{ type: 'insert', value: row }]
  )
  yield* connectionsService.publish({
    type: 'insert',
    userIds: [userId],
    where: inWorkspace,
  })
})
