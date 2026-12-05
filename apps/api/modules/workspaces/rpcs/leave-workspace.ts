import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './schemas'

export const LeaveWorkspace = Rpc.make('LeaveWorkspace', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: { workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
