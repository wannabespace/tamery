import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const ListSeats = makeRpc('ListSeats', {
  success: Schema.Array(
    Schema.Struct({ email: Schema.String, id: Schema.String })
  ),
}).middleware(Auth)
