import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { AuthApiError } from './schemas'

export const LeaveWorkspace = Rpc.make('LeaveWorkspace', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: { workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
