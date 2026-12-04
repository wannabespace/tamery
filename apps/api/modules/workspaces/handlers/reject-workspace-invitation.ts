import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { memberEvents } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const rejectWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'RejectWorkspaceInvitation',
  Effect.gen(function* makeRejectWorkspaceInvitation() {
    const notify = yield* memberEvents
    return (input) =>
      Effect.gen(function* reject() {
        const { headers } = yield* RequestInfo
        const { invitation } = yield* authApi(() =>
          auth.api.rejectInvitation({ body: input, headers })
        )
        if (invitation) {
          yield* notify.members(invitation.organizationId)
          yield* notify.invitation(invitation.email, invitation.id)
        }
      })
  })
)
