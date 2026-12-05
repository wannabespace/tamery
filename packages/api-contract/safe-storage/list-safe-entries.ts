import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'

export const ListSafeEntries = makeRpc('ListSafeEntries', {
  success: Schema.Array(
    Schema.Struct({ createdAt: Schema.Date, name: Schema.String })
  ),
}).middleware(Auth)
