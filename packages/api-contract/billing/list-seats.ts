import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'

export const ListSeats = Rpc.make('ListSeats', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Struct({ email: Schema.String, id: Schema.String })
  ),
}).middleware(Auth)
