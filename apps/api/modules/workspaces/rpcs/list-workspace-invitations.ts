import { INVITABLE_ROLES } from '@tamery/shared/workspace'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'

export const InvitableRole = Schema.Literals(INVITABLE_ROLES)

export const ListWorkspaceInvitations = Rpc.make('ListWorkspaceInvitations', {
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
