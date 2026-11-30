import { users } from '@tamery/db/schema'
import { invitableRole } from '@tamery/shared/workspace'
import { inArray } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { auth } from '~/lib/auth'
import { authMiddleware, orpc } from '~/orpc'
import { Db } from '~/platform/db'

import { syncMembership } from './membership'

const invitationInput = Schema.Struct({ invitationId: Schema.String })

export const invitations = orpc
  .use(authMiddleware)
  .effect(function* invitationsHandler({ context: { headers } }) {
    const now = new Date()
    const all = yield* Effect.promise(() =>
      auth.api.listUserInvitations({ headers })
    )
    const pending = all.filter((invitation) => invitation.expiresAt > now)
    const db = yield* Db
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
        inviters.find((inviter) => inviter.id === inviterId)?.name ?? null,
      role: invitableRole.parse(role),
      workspaceName: organizationName,
    }))
  })

export const acceptInvitation = orpc
  .use(authMiddleware)
  .input(invitationInput)
  .effect(function* acceptInvitationHandler({
    context: { headers, user },
    input,
  }) {
    const accepted = yield* Effect.promise(() =>
      auth.api.acceptInvitation({ body: input, headers })
    ).pipe(
      Effect.tap((joined) =>
        syncMembership(user.id, joined.member.organizationId)
      ),
      Effect.uninterruptible
    )

    return { workspaceId: accepted.member.organizationId }
  })

export const rejectInvitation = orpc
  .use(authMiddleware)
  .input(invitationInput)
  .effect(function* rejectInvitationHandler({ context: { headers }, input }) {
    yield* Effect.promise(() =>
      auth.api.rejectInvitation({ body: input, headers })
    )
  })
