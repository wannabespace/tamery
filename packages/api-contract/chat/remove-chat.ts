import { Uuid7 } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveChat = makeRpc('RemoveChat', {
  payload: { id: Uuid7 },
}).middleware(Auth)
