import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError, Invitation } from './accept-workspace-invitation'

export const CancelWorkspaceInvitation = Rpc.make('CancelWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)
