import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'
import { WorkspaceId } from './invite-workspace-member'

export const RemoveWorkspaceMember = Rpc.make('RemoveWorkspaceMember', {
  error: AuthApiError,
  payload: { memberId: Schema.String, workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
