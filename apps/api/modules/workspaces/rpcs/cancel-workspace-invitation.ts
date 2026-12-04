import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError, Invitation } from './schemas'

export const CancelWorkspaceInvitation = Rpc.make('CancelWorkspaceInvitation', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: Invitation,
})
  .middleware(Auth)
  .annotate(LogPayload, true)
