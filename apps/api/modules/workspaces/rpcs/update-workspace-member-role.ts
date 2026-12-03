import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'
import { WorkspaceRole } from './create-workspace'
import { WorkspaceId } from './invite-workspace-member'

export const UpdateWorkspaceMemberRole = Rpc.make('UpdateWorkspaceMemberRole', {
  error: AuthApiError,
  payload: {
    memberId: Schema.String,
    role: WorkspaceRole,
    workspaceId: WorkspaceId,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
