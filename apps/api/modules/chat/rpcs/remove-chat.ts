import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const RemoveChat = Rpc.make('RemoveChat', {
  payload: { id: Uuid7 },
}).middleware(Auth)
