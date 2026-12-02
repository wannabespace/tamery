import {
  invitableRole,
  MEMBER_MANAGER_ROLES,
  workspaceRole,
} from '@tamery/shared/workspace'
import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import type {
  InvitationPayload,
  WorkspacePayload,
  WorkspacesInvitePayload,
  WorkspacesRemoveMemberPayload,
  WorkspacesUpdateMemberRolePayload,
} from '../../rpcs'
import { changeMembership } from './membership'

export const members = Effect.fn('workspaces.members')(function* members(
  input: typeof WorkspacePayload.Type
) {
  const { headers } = yield* RequestInfo
  const { user } = yield* CurrentSession
  const query = { organizationId: input.workspaceId }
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
})

export const invite = Effect.fn('workspaces.invite')(function* invite(
  input: typeof WorkspacesInvitePayload.Type
) {
  const { headers } = yield* RequestInfo
  yield* authApi(() =>
    auth.api.createInvitation({
      body: {
        email: input.email,
        organizationId: input.workspaceId,
        role: input.role,
      },
      headers,
    })
  )
})

export const cancelInvitation = Effect.fn('workspaces.cancelInvitation')(
  function* cancelInvitation(input: typeof InvitationPayload.Type) {
    const { headers } = yield* RequestInfo
    yield* authApi(() => auth.api.cancelInvitation({ body: input, headers }))
  }
)

export const removeMember = Effect.fn('workspaces.removeMember')(
  function* removeMember(input: typeof WorkspacesRemoveMemberPayload.Type) {
    const { headers } = yield* RequestInfo
    yield* changeMembership(
      () =>
        auth.api.removeMember({
          body: {
            memberIdOrEmail: input.memberId,
            organizationId: input.workspaceId,
          },
          headers,
        }),
      (removed) => [removed.member.userId, input.workspaceId]
    )
  }
)

export const updateMemberRole = Effect.fn('workspaces.updateMemberRole')(
  function* updateMemberRole(
    input: typeof WorkspacesUpdateMemberRolePayload.Type
  ) {
    const { headers } = yield* RequestInfo
    yield* changeMembership(
      () =>
        auth.api.updateMemberRole({
          body: {
            memberId: input.memberId,
            organizationId: input.workspaceId,
            role: input.role,
          },
          headers,
        }),
      (member) => [member.userId, input.workspaceId]
    )
  }
)

export const leave = Effect.fn('workspaces.leave')(function* leave(
  input: typeof WorkspacePayload.Type
) {
  const { headers } = yield* RequestInfo
  const { user } = yield* CurrentSession
  yield* changeMembership(
    () =>
      auth.api.leaveOrganization({
        body: { organizationId: input.workspaceId },
        headers,
      }),
    () => [user.id, input.workspaceId]
  )
})
