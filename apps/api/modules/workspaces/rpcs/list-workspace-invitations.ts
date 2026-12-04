import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError, InvitableRole } from './schemas'

export const ListWorkspaceInvitations = Rpc.make('ListWorkspaceInvitations', {
  defect: RpcDefect,
  error: AuthApiError,
  success: Schema.Array(
    Schema.Struct({
      id: Schema.String,
      inviterName: Schema.NullOr(Schema.String),
      role: InvitableRole,
      workspaceName: Schema.String,
    })
  ),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
