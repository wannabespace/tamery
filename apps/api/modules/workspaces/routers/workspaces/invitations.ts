import { users } from '@tamery/db/schema'
import { invitableRole } from '@tamery/shared/workspace'
import { inArray } from 'drizzle-orm'
import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'
import { CurrentSession, RequestInfo } from '~/rpc/context'

import type { InvitationPayload } from '../../rpcs'
import { changeMembership } from './membership'

export const invitations = Effect.fn('workspaces.invitations')(
  function* invitations() {
    const { headers } = yield* RequestInfo
    const now = new Date()
    const all = yield* authApi(() => auth.api.listUserInvitations({ headers }))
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
  }
)

export const acceptInvitation = Effect.fn('workspaces.acceptInvitation')(
  function* acceptInvitation(input: typeof InvitationPayload.Type) {
    const { headers } = yield* RequestInfo
    const { user } = yield* CurrentSession
    const accepted = yield* changeMembership(
      () => auth.api.acceptInvitation({ body: input, headers }),
      (joined) => [user.id, joined.member.organizationId]
    )

    return { workspaceId: accepted.member.organizationId }
  }
)

export const rejectInvitation = Effect.fn('workspaces.rejectInvitation')(
  function* rejectInvitation(input: typeof InvitationPayload.Type) {
    const { headers } = yield* RequestInfo
    yield* authApi(() => auth.api.rejectInvitation({ body: input, headers }))
  }
)
