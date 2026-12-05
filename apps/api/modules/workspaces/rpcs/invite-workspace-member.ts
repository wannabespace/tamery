import { RpcDefect } from '@tamery/shared/rpc'
import { Email, Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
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
