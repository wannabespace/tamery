import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const ListSessions = Rpc.make('ListSessions', {
  defect: RpcDefect,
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
