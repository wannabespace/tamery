import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError, InvitableRole } from './schemas'

export const ListWorkspaceInvitations = makeRpc('ListWorkspaceInvitations', {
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
