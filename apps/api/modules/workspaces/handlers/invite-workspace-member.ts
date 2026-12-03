import { Effect } from 'effect'

import { auth } from '~/lib/auth'
import { authApi } from '~/rpc/auth-api'
import { RequestInfo } from '~/rpc/context'

import { WorkspacesRpcs } from '../rpcs'

export const inviteWorkspaceMemberHandler = WorkspacesRpcs.toLayerHandler(
  'InviteWorkspaceMember',
  ({ email, role, workspaceId }) =>
    Effect.andThen(RequestInfo, ({ headers }) =>
      Effect.asVoid(
        authApi(() =>
          auth.api.createInvitation({
            body: { email, organizationId: workspaceId, role },
            headers,
          })
        )
      )
    )
)
