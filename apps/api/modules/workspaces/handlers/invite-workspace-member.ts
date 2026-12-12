import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'

import { memberEvents } from '../membership'

export const inviteWorkspaceMemberHandler = WorkspacesRpcs.toLayerHandler(
  'InviteWorkspaceMember',
  Effect.gen(function* makeInviteWorkspaceMember() {
    const notify = yield* memberEvents
    return ({ email, role, workspaceId }) =>
      Effect.gen(function* invite() {
        const { headers } = yield* RequestInfo
        const invitation = yield* authApi(() =>
          auth.api.createInvitation({
            body: { email, organizationId: workspaceId, role },
            headers,
          })
        )
        yield* notify.members(workspaceId)
        yield* notify.invitation(invitation.email, invitation.id)
      }).pipe(Db.orDie)
  })
)
