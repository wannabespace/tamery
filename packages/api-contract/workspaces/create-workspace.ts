import { MissingPermission } from '@tamery/shared/errors/permissions'
import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { LogPayload, Permissions } from '../middleware'
import { Workspace } from './schemas'

export const CreateWorkspace = makeRpc('CreateWorkspace', {
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
