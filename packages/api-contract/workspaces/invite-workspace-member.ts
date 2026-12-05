import { makeRpc } from '@tamery/shared/rpc'
import { Email, Uuid7 } from '@tamery/shared/schemas'

import { Auth, LogPayload } from '../middleware'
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
