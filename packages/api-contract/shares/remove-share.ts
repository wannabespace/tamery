import { Uuid } from '@tamery/shared/schemas'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const RemoveShare = makeRpc('RemoveShare', {
  payload: { id: Uuid },
}).middleware(Auth)
