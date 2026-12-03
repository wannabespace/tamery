import { Forbidden } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RenameWorkspace = Rpc.make('RenameWorkspace', {
  error: Forbidden,
  payload: { name: Schema.NonEmptyString, workspaceId: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
