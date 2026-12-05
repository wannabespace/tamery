import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { AuthApiError, Invitation } from './schemas'

export const CancelWorkspaceInvitation = makeRpc('CancelWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)
