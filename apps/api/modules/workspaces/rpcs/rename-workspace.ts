import { Forbidden } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'

export const RenameWorkspace = Rpc.make('RenameWorkspace', {
  defect: RpcDefect,
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
