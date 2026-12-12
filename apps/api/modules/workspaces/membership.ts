import {
  connections,
  users,
  workspaces as workspacesTable,
} from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { Connections } from '~/modules/connections'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'

import { invitationEvents, workspaceEvents } from './publishers'
import { Workspaces } from './workspaces'

export const memberEvents = Effect.gen(function* makeMemberEvents() {
  const db = yield* Db
  const events = yield* workspaceEvents
  const invitations = yield* invitationEvents
  const workspaces = yield* Workspaces

  return {
    invitation: Effect.fn(function* invitation(
      email: string,
      invitationId: string
    ) {
      const [invitee] = yield* db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.email, email))
        .limit(1)
      if (invitee) {
        yield* invitations.publish(invitee.id, invitationId)
      }
    }),
    members: Effect.fn(function* members(workspaceId: string) {
      const inWorkspace = eq(workspacesTable.id, workspaceId)
      const userIds = yield* workspaces.memberIds(workspaceId)
      yield* Effect.all(
        userIds.map((userId) =>
          workspaces
            .rows(userId, inWorkspace)
            .pipe(
              Effect.andThen(([row]) =>
                row
                  ? events.publish(userId, { type: 'update', value: row })
                  : Effect.void
              )
            )
        ),
        { concurrency: 'unbounded' }
      )
    }),
  }
})

export const membershipChanges = Effect.gen(function* makeMembershipChanges() {
  const background = yield* BackgroundWork
  const connectionsService = yield* Connections
  const events = yield* workspaceEvents
  const notify = yield* memberEvents
  const workspaces = yield* Workspaces

  const syncMembership = Effect.fn(function* syncMembership(
    userId: string,
    workspaceId: string
  ) {
    const [[row]] = yield* Effect.all(
      [
        workspaces.rows(userId, eq(workspacesTable.id, workspaceId)),
        workspaces.revokeNonEditorShares(workspaceId),
        connectionsService.clearStaleRoutes(workspaceId),
      ],
      { concurrency: 'unbounded' }
    )
    const inWorkspace = eq(connections.workspaceId, workspaceId)
    yield* notify.members(workspaceId)
    if (!row) {
      yield* connectionsService.publish({
        type: 'delete',
        userIds: [userId],
        where: inWorkspace,
      })
      yield* events.publish(userId, { key: workspaceId, type: 'delete' })
      return
    }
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
