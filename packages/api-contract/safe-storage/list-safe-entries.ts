import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'

export const ListSafeEntries = Rpc.make('ListSafeEntries', {
  defect: RpcDefect,
  success: Schema.Array(
    Schema.Struct({ createdAt: Schema.Date, name: Schema.String })
  ),
}).middleware(Auth)
