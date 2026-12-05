import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { AuthApiError, Invitation } from './schemas'

export const RejectWorkspaceInvitation = makeRpc('RejectWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)
