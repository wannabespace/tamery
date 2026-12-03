import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'
import { WorkspaceRole } from './create-workspace'
import { WorkspaceId } from './invite-workspace-member'
import { InvitableRole } from './list-workspace-invitations'

export const ListWorkspaceMembers = Rpc.make('ListWorkspaceMembers', {
  error: AuthApiError,
  payload: { workspaceId: WorkspaceId },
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
