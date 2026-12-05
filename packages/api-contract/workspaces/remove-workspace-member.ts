import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { AuthApiError } from './schemas'

export const RemoveWorkspaceMember = makeRpc('RemoveWorkspaceMember', {
  error: AuthApiError,
  payload: { memberId: Schema.String, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
