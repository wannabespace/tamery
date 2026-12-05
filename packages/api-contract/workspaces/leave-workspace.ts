import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError } from './schemas'

export const LeaveWorkspace = makeRpc('LeaveWorkspace', {
  error: AuthApiError,
  payload: { workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
