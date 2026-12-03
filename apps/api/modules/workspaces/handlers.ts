import {
  users,
  workspaces as workspacesTable,
  connections,
} from '@tamery/db/schema'
import { Forbidden } from '@tamery/shared/errors/http'
import {
  invitableRole,
  MEMBER_MANAGER_ROLES,
  workspaceRole,
} from '@tamery/shared/workspace'
import { eq, inArray } from 'drizzle-orm'
import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { Connections } from '~/modules/connections'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { Publisher } from '~/platform/publisher'
import { authApi } from '~/rpc/auth-api'
import { CurrentSession, RequestInfo } from '~/rpc/context'
import { requirePermission } from '~/rpc/permissions'
import { SyncChange } from '~/rpc/schemas'
import { createEvents, createSync, idIn } from '~/rpc/sync'

import { WorkspacesRpcs } from './rpcs'
import { Workspace } from './rpcs/create-workspace'
import { Workspaces } from './workspaces'

const workspaceEvents = Publisher.channel(
  'publisher:workspaces',
  SyncChange(Workspace)
)

export const workspacesHandlers = WorkspacesRpcs.toLayer(
  Effect.gen(function* makeWorkspacesHandlers() {
    const background = yield* BackgroundWork
    const connectionsService = yield* Connections
    const db = yield* Db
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

    const changeMembership = <A>(
      change: () => Promise<A>,
      member: (changed: A) => [userId: string, workspaceId: string]
    ) =>
      background.finish(
        authApi(change).pipe(
          Effect.tap((changed) => syncMembership(...member(changed)))
        )
      )

    return WorkspacesRpcs.of({
      AcceptWorkspaceInvitation: (input) =>
        Effect.gen(function* acceptInvitation() {
          const { headers } = yield* RequestInfo
          const { user } = yield* CurrentSession
          const accepted = yield* changeMembership(
            () => auth.api.acceptInvitation({ body: input, headers }),
            (joined) => [user.id, joined.member.organizationId]
          )
          return { workspaceId: accepted.member.organizationId }
        }),
      CancelWorkspaceInvitation: (input) =>
        Effect.andThen(RequestInfo, ({ headers }) =>
          Effect.asVoid(
            authApi(() => auth.api.cancelInvitation({ body: input, headers }))
          )
        ),
      CreateWorkspace: ({ name }) =>
        Effect.gen(function* create() {
          yield* requirePermission('workspace.create')
          const { user } = yield* CurrentSession
          const workspace = yield* workspaces.create(user.id, name)
          yield* events.publish(user.id, { type: 'insert', value: workspace })
          return workspace
        }),
      WorkspaceEvents: createEvents(workspaceEvents),
      ListWorkspaceInvitations: () =>
        Effect.gen(function* invitations() {
          const { headers } = yield* RequestInfo
          const now = new Date()
          const all = yield* authApi(() =>
            auth.api.listUserInvitations({ headers })
          )
          const pending = all.filter((invitation) => invitation.expiresAt > now)
          const inviters =
            pending.length > 0
              ? yield* db
                  .select({ id: users.id, name: users.name })
                  .from(users)
                  .where(
                    inArray(
                      users.id,
                      pending.map((invitation) => invitation.inviterId)
                    )
                  )
              : []
          return pending.map(({ id, inviterId, organizationName, role }) => ({
            id,
            inviterName:
              inviters.find((inviter) => inviter.id === inviterId)?.name ??
              null,
            role: invitableRole.parse(role),
            workspaceName: organizationName,
          }))
        }),
      InviteWorkspaceMember: ({ email, role, workspaceId }) =>
        Effect.andThen(RequestInfo, ({ headers }) =>
          Effect.asVoid(
            authApi(() =>
              auth.api.createInvitation({
                body: { email, organizationId: workspaceId, role },
                headers,
              })
            )
          )
        ),
      LeaveWorkspace: ({ workspaceId }) =>
        Effect.gen(function* leave() {
          const { headers } = yield* RequestInfo
          const { user } = yield* CurrentSession
          yield* changeMembership(
            () =>
              auth.api.leaveOrganization({
                body: { organizationId: workspaceId },
                headers,
              }),
            () => [user.id, workspaceId]
          )
        }),
      ListWorkspaceMembers: ({ workspaceId }) =>
        Effect.gen(function* members() {
          const { headers } = yield* RequestInfo
          const { user } = yield* CurrentSession
          const query = { organizationId: workspaceId }
          const { members: rows } = yield* authApi(() =>
            auth.api.listMembers({ headers, query })
          )
          const canManage = rows.some(
            (row) =>
              row.userId === user.id &&
              MEMBER_MANAGER_ROLES.includes(workspaceRole.parse(row.role))
          )
          const invitations = canManage
            ? yield* authApi(() => auth.api.listInvitations({ headers, query }))
            : []
          const now = new Date()
          return {
            invitations: invitations
              .filter(
                (invitation) =>
                  invitation.status === 'pending' && invitation.expiresAt > now
              )
              .map(({ email, id, role }) => ({
                email,
                id,
                role: invitableRole.parse(role),
              })),
            members: rows.map(({ id, role, user: member, userId }) => ({
              email: member.email,
              id,
              isYou: userId === user.id,
              name: member.name,
              role: workspaceRole.parse(role),
            })),
          }
        }),
      RejectWorkspaceInvitation: (input) =>
        Effect.andThen(RequestInfo, ({ headers }) =>
          Effect.asVoid(
            authApi(() => auth.api.rejectInvitation({ body: input, headers }))
          )
        ),
      RemoveWorkspaceMember: ({ memberId, workspaceId }) =>
        Effect.andThen(RequestInfo, ({ headers }) =>
          Effect.asVoid(
            changeMembership(
              () =>
                auth.api.removeMember({
                  body: {
                    memberIdOrEmail: memberId,
                    organizationId: workspaceId,
                  },
                  headers,
                }),
              (removed) => [removed.member.userId, workspaceId]
            )
          )
        ),
      RenameWorkspace: ({ name, workspaceId }) =>
        Effect.gen(function* rename() {
          const { user } = yield* CurrentSession
          if (!(yield* workspaces.rename(user.id, workspaceId, name))) {
            return yield* new Forbidden({
              message: 'Only owners and admins can rename this workspace.',
            })
          }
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
      SyncWorkspaces: createSync(Workspace, (_db, userId) => ({
        rows: (ids) => workspaces.rows(userId, idIn(workspacesTable.id, ids)),
        versions: workspaces.versions(userId),
      })),
      UpdateWorkspaceMemberRole: ({ memberId, role, workspaceId }) =>
        Effect.andThen(RequestInfo, ({ headers }) =>
          Effect.asVoid(
            changeMembership(
              () =>
                auth.api.updateMemberRole({
                  body: { memberId, organizationId: workspaceId, role },
                  headers,
                }),
              (member) => [member.userId, workspaceId]
            )
          )
        ),
    })
  })
)
