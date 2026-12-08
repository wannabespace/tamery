import { CurrentSession, RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import {
  invitableRole,
  MEMBER_MANAGER_ROLES,
  workspaceRole,
} from '@tamery/shared/workspace'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { authApi } from '~/rpc/auth-api'

export const listWorkspaceMembersHandler = WorkspacesRpcs.toLayerHandler(
  'ListWorkspaceMembers',
  ({ workspaceId }) =>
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
    })
)
