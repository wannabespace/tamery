import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError, Invitation } from './schemas'

export const AcceptWorkspaceInvitation = Rpc.make('AcceptWorkspaceInvitation', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: Invitation,
  success: Schema.Struct({ workspaceId: Schema.String }),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
