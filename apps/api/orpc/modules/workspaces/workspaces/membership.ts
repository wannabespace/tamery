import { connections, workspaces as workspacesTable } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections'
import { Workspaces } from '~/modules/workspaces/workspaces'
import { BackgroundWork } from '~/platform/background'

import { publisher } from './events'

const syncMembership = Effect.fn(function* syncMembership(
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

export const changeMembership = <A>(
  change: () => Promise<A>,
  member: (changed: A) => [userId: string, workspaceId: string]
) =>
  Effect.andThen(BackgroundWork, (background) =>
    background.finish(
      Effect.promise(change).pipe(
        Effect.tap((changed) => syncMembership(...member(changed)))
      )
    )
  )
