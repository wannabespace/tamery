import {
  INVITABLE_ROLES,
  invitableRole,
  MEMBER_MANAGER_ROLES,
  WORKSPACE_ROLES,
  workspaceRole,
} from '@tamery/shared/workspace'
import { Effect, Schema } from 'effect'
import isEmail from 'validator/lib/isEmail.js'

import { auth } from '~/lib/auth'
import { authMiddleware, orpc } from '~/orpc'

import { syncMembership } from './membership'

const workspaceId = Schema.String.check(Schema.isUUID(7))

export const members = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ workspaceId }))
  .effect(function* membersHandler({ context: { headers, user }, input }) {
    const query = { organizationId: input.workspaceId }
    const { members: rows } = yield* Effect.promise(() =>
      auth.api.listMembers({ headers, query })
    )
    const canManage = rows.some(
      (row) =>
        row.userId === user.id &&
        MEMBER_MANAGER_ROLES.includes(workspaceRole.assert(row.role))
    )
    const invitations = canManage
      ? yield* Effect.promise(() =>
          auth.api.listInvitations({ headers, query })
        )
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
          role: invitableRole.assert(role),
        })),
      members: rows.map(({ id, role, user: member, userId }) => ({
        email: member.email,
        id,
        isYou: userId === user.id,
        name: member.name,
        role: workspaceRole.assert(role),
      })),
    }
  })

export const invite = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      email: Schema.String.check(
        Schema.makeFilter((value: string) => isEmail(value), {
          expected: 'an email address',
        })
      ),
      role: Schema.Literals(INVITABLE_ROLES),
      workspaceId,
    })
  )
  .effect(function* inviteHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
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

export const cancelInvitation = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ invitationId: Schema.String }))
  .effect(function* cancelInvitationHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
      auth.api.cancelInvitation({ body: input, headers })
    )
  })

export const removeMember = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ memberId: Schema.String, workspaceId }))
  .effect(function* removeMemberHandler({ context: { headers }, input }) {
    const removed = yield* Effect.promise(() =>
      auth.api.removeMember({
        body: {
          memberIdOrEmail: input.memberId,
          organizationId: input.workspaceId,
        },
        headers,
      })
    )

    yield* syncMembership(removed.member.userId, input.workspaceId)
  })

export const updateMemberRole = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      memberId: Schema.String,
      role: Schema.Literals(WORKSPACE_ROLES),
      workspaceId,
    })
  )
  .effect(function* updateMemberRoleHandler({ context: { headers }, input }) {
    const member = yield* Effect.promise(() =>
      auth.api.updateMemberRole({
        body: {
          memberId: input.memberId,
          organizationId: input.workspaceId,
          role: input.role,
        },
        headers,
      })
    )

    yield* syncMembership(member.userId, input.workspaceId)
  })

export const leave = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ workspaceId }))
  .effect(function* leaveHandler({ context: { headers, user }, input }) {
    yield* Effect.promise(() =>
      auth.api.leaveOrganization({
        body: { organizationId: input.workspaceId },
        headers,
      })
    )
    yield* syncMembership(user.id, input.workspaceId)
  })
