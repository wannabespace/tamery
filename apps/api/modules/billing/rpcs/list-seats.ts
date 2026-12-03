import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const ListSeats = Rpc.make('ListSeats', {
  success: Schema.mutable(
    Schema.Array(Schema.Struct({ email: Schema.String, id: Schema.String }))
  ),
}).middleware(Auth)
