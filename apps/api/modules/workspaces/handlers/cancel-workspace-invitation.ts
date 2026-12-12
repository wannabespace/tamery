import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'

import { memberEvents } from '../membership'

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
      }).pipe(Db.orDie)
  })
)
