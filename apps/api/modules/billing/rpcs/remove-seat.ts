import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const RemoveSeat = Rpc.make('RemoveSeat', {
  payload: { id: Schema.String.check(Schema.isUUID(7)) },
}).middleware(Auth)
