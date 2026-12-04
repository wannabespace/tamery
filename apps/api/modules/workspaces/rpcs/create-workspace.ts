import { MissingPermission } from '@tamery/shared/errors/permissions'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { Workspace } from './schemas'

export const CreateWorkspace = Rpc.make('CreateWorkspace', {
  defect: RpcDefect,
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
