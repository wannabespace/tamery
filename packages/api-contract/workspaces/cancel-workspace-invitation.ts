import { makeRpc } from '@tamery/shared/rpc'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError, Invitation } from './schemas'

export const CancelWorkspaceInvitation = makeRpc('CancelWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)
