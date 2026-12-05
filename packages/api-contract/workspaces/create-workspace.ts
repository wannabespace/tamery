import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Schema } from 'effect'

import { LogPayload, Permissions } from '../middleware'
import { makeRpc } from '../rpc'
import { Workspace } from './schemas'

export const CreateWorkspace = makeRpc('CreateWorkspace', {
  error: MissingPermission,
  payload: { name: Schema.NonEmptyString },
  success: Workspace,
})
  .middleware(Permissions)
  .annotate(LogPayload, true)
