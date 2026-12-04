import { connections, workspaces as workspacesTable } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections'
import { BackgroundWork } from '~/platform/background'
import { authApi } from '~/rpc/auth-api'

import { workspaceEvents } from './publishers'
import { Workspaces } from './workspaces'

export const membershipChanges = Effect.gen(function* makeMembershipChanges() {
  const background = yield* BackgroundWork
  const connectionsService = yield* Connections
  const events = yield* workspaceEvents
  const workspaces = yield* Workspaces

  const syncMembership = Effect.fn(function* syncMembership(
    userId: string,
    workspaceId: string
  ) {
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
      yield* events.publish(userId, { key: workspaceId, type: 'delete' })
      return
    }
    yield* events.publish(userId, { type: 'insert', value: row })
    yield* connectionsService.publish({
      type: 'insert',
      userIds: [userId],
      where: inWorkspace,
    })
  })

  return <A>(
    change: () => Promise<A>,
    member: (changed: A) => [userId: string, workspaceId: string]
  ) =>
    background.finish(
      authApi(change).pipe(
        Effect.tap((changed) => syncMembership(...member(changed)))
      )
    )
})
