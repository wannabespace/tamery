import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { WorkspacesRpcs } from '../rpcs'

export const cancelWorkspaceInvitationHandler = WorkspacesRpcs.toLayerHandler(
  'CancelWorkspaceInvitation',
  (input) =>
    Effect.andThen(RequestInfo, ({ headers }) =>
      Effect.asVoid(
        authApi(() => auth.api.cancelInvitation({ body: input, headers }))
      )
    )
)
