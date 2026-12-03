import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './accept-workspace-invitation'
import { WorkspaceId } from './invite-workspace-member'

export const LeaveWorkspace = Rpc.make('LeaveWorkspace', {
  error: AuthApiError,
  payload: { workspaceId: WorkspaceId },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
