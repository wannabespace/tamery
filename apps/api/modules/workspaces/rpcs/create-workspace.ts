import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { LogPayload, Permissions } from '../../../rpc/middleware'
import { Workspace } from './schemas'

export const CreateWorkspace = Rpc.make('CreateWorkspace', {
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
