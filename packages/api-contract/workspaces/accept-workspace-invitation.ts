import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { AuthApiError, Invitation } from './schemas'

export const AcceptWorkspaceInvitation = makeRpc('AcceptWorkspaceInvitation', {
  error: AuthApiError,
  payload: Invitation,
  success: Schema.Struct({ workspaceId: Schema.String }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
