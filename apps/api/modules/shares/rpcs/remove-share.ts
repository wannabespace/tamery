import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid } from '../../../rpc/schemas'

export const RemoveShare = Rpc.make('RemoveShare', {
  payload: { id: Uuid },
}).middleware(Auth)
