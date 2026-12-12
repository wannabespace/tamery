import { RequestInfo } from '@tamery/api-contract/context'
import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'
import { Effect } from 'effect'

import { auth } from '~/auth/auth'
import { Db } from '~/platform/db'
import { authApi } from '~/rpc/auth-api'

import { memberEvents } from '../membership'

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
      }).pipe(Db.orDie)
  })
)
