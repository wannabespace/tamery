import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { UuidV7 } from './create-connection'

export const RemoveConnectionResource = Rpc.make('RemoveConnectionResource', {
  payload: { id: UuidV7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
