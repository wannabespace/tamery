import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveConnectionResource = Rpc.make('RemoveConnectionResource', {
  payload: { id: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
