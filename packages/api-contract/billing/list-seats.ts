import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const ListSeats = makeRpc('ListSeats', {
  success: Schema.Array(
    Schema.Struct({ email: Schema.String, id: Schema.String })
  ),
}).middleware(Auth)
