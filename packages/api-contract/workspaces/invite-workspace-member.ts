import { Email, Uuid7 } from '@tamery/shared/schemas'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { AuthApiError, InvitableRole } from './schemas'

export const InviteWorkspaceMember = makeRpc('InviteWorkspaceMember', {
  error: AuthApiError,
  payload: {
    email: Email,
    role: InvitableRole,
    workspaceId: Uuid7,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
