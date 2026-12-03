import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveSeat = Rpc.make('RemoveSeat', {
  payload: { id: Uuid7 },
}).middleware(Auth)
