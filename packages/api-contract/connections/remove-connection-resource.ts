import { Uuid7 } from '@tamery/shared/schemas'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveConnectionResource = makeRpc('RemoveConnectionResource', {
  payload: { id: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
