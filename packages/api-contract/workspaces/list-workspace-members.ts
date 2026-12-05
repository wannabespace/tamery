import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError, InvitableRole, WorkspaceRole } from './schemas'

export const ListWorkspaceMembers = makeRpc('ListWorkspaceMembers', {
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
