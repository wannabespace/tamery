import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { memberEvents } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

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
      })
  })
)
