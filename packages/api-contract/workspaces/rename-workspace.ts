import { Forbidden } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'

export const RenameWorkspace = makeRpc('RenameWorkspace', {
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
