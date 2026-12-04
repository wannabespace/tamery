import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { WorkspacesRpcs } from '../rpcs'

export const rejectWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'RejectWorkspaceInvitation',
  (input) =>
    Effect.andThen(RequestInfo, ({ headers }) =>
      Effect.asVoid(
        authApi(() => auth.api.rejectInvitation({ body: input, headers }))
      )
    )
)
