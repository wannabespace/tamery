import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { Auth, LogPayload } from '../middleware'

export const RemoveConnectionResource = makeRpc('RemoveConnectionResource', {
  payload: { id: Uuid7 },
})
  .middleware(Auth)
  .annotate(LogPayload, true)
