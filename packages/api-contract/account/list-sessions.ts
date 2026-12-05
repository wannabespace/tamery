import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'

export const ListSessions = makeRpc('ListSessions', {
  success: Schema.Array(
    Schema.Struct({
      current: Schema.Boolean,
      id: Schema.String,
      ipAddress: Schema.NullOr(Schema.String),
      lastActiveAt: Schema.Date,
      userAgent: Schema.NullOr(Schema.String),
    })
  ),
}).middleware(Auth)
