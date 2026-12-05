import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError, InvitableRole, WorkspaceRole } from './schemas'

export const ListWorkspaceMembers = Rpc.make('ListWorkspaceMembers', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: { workspaceId: Uuid7 },
  success: Schema.Struct({
    invitations: Schema.Array(
      Schema.Struct({
        email: Schema.String,
        id: Schema.String,
        role: InvitableRole,
      })
    ),
    members: Schema.Array(
      Schema.Struct({
        email: Schema.String,
        id: Schema.String,
        isYou: Schema.Boolean,
        name: Schema.String,
        role: WorkspaceRole,
      })
    ),
  }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
