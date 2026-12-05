import { Forbidden } from '@tamery/shared/errors/http'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'

export const RenameWorkspace = makeRpc('RenameWorkspace', {
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
