import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { users } from '@tamery/db/schema'
import { invitableRole } from '@tamery/shared/workspace'
import { inArray } from 'drizzle-orm'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'

export const listWorkspaceInvitationsHandler = WorkspacesRpcs.toLayerHandler(
  'ListWorkspaceInvitations',
  Effect.gen(function* makeListWorkspaceInvitations() {
    const db = yield* Db
    return () =>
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
            inviters.find((inviter) => inviter.id === inviterId)?.name ?? null,
          role: invitableRole.parse(role),
          workspaceName: organizationName,
        }))
      }).pipe(Db.orDie)
  })
)
