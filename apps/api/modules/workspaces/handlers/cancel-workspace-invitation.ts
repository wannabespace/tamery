import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { memberEvents } from '../membership'
import { WorkspacesRpcs } from '../rpcs'

export const cancelWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'CancelWorkspaceInvitation',
  Effect.gen(function* makeCancelWorkspaceInvitation() {
    const notify = yield* memberEvents
    return (input) =>
      Effect.gen(function* cancel() {
        const { headers } = yield* RequestInfo
        const invitation = yield* authApi(() =>
          auth.api.cancelInvitation({ body: input, headers })
        )
        if (invitation) {
          yield* notify.members(invitation.organizationId)
          yield* notify.invitation(invitation.email, invitation.id)
        }
      })
  })
)
