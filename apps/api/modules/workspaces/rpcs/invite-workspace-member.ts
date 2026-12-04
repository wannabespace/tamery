import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Email, Uuid7 } from '../../../rpc/schemas'
import { AuthApiError, InvitableRole } from './schemas'

export const InviteWorkspaceMember = Rpc.make('InviteWorkspaceMember', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: {
    email: Email,
    role: InvitableRole,
    workspaceId: Uuid7,
  },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
