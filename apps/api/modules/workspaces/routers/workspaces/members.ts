import {
  invitableRole,
  MEMBER_MANAGER_ROLES,
  workspaceRole,
} from '@tamery/shared/workspace'
import { Effect } from 'effect'
import { z } from 'zod'

import { auth } from '~/lib/auth'
import { authMiddleware, orpc } from '~/orpc'

import { syncMembership } from './membership'

const workspaceId = z.uuid({ version: 'v7' })

export const members = orpc
  .use(authMiddleware)
  .input(z.object({ workspaceId }))
  .effect(function* membersHandler({ context: { headers, user }, input }) {
    const query = { organizationId: input.workspaceId }
    const { members: rows } = yield* Effect.promise(() =>
      auth.api.listMembers({ headers, query })
    )
    const canManage = rows.some(
      (row) =>
        row.userId === user.id &&
        MEMBER_MANAGER_ROLES.includes(workspaceRole.parse(row.role))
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

export const invite = orpc
  .use(authMiddleware)
  .input(z.object({ email: z.email(), role: invitableRole, workspaceId }))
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
  .input(z.object({ invitationId: z.string() }))
  .effect(function* cancelInvitationHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
      auth.api.cancelInvitation({ body: input, headers })
    )
  })

export const removeMember = orpc
  .use(authMiddleware)
  .input(z.object({ memberId: z.string(), workspaceId }))
  .effect(function* removeMemberHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
      auth.api.removeMember({
        body: {
          memberIdOrEmail: input.memberId,
          organizationId: input.workspaceId,
        },
        headers,
      })
    ).pipe(
      Effect.andThen((removed) =>
        syncMembership(removed.member.userId, input.workspaceId)
      ),
      Effect.uninterruptible
    )
  })

export const updateMemberRole = orpc
  .use(authMiddleware)
  .input(z.object({ memberId: z.string(), role: workspaceRole, workspaceId }))
  .effect(function* updateMemberRoleHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
      auth.api.updateMemberRole({
        body: {
          memberId: input.memberId,
          organizationId: input.workspaceId,
          role: input.role,
        },
        headers,
      })
    ).pipe(
      Effect.andThen((member) =>
        syncMembership(member.userId, input.workspaceId)
      ),
      Effect.uninterruptible
    )
  })

export const leave = orpc
  .use(authMiddleware)
  .input(z.object({ workspaceId }))
  .effect(function* leaveHandler({ context: { headers, user }, input }) {
    yield* Effect.promise(() =>
      auth.api.leaveOrganization({
        body: { organizationId: input.workspaceId },
        headers,
      })
    ).pipe(
      Effect.andThen(syncMembership(user.id, input.workspaceId)),
      Effect.uninterruptible
    )
  })
