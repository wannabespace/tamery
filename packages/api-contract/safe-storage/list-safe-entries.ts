import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const ListSafeEntries = makeRpc('ListSafeEntries', {
  success: Schema.Array(
    Schema.Struct({ createdAt: Schema.Date, name: Schema.String })
  ),
}).middleware(Auth)
