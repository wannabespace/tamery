import { makeRpc } from '@tamery/shared/rpc'
import { Uuid } from '@tamery/shared/schemas'

import { Auth } from '../middleware'

export const RemoveShare = makeRpc('RemoveShare', {
  payload: { id: Uuid },
}).middleware(Auth)
