import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { AuthApiError } from './schemas'

export const RemoveWorkspaceMember = Rpc.make('RemoveWorkspaceMember', {
  defect: RpcDefect,
  error: AuthApiError,
  payload: { memberId: Schema.String, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
