import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, LogPayload, RequestLog, RateLimit } from '../../rpc/middleware'

export const RevokeSession = Rpc.make('RevokeSession', {
  payload: { id: Schema.String },
}).middleware(Auth)

export const ListSessions = Rpc.make('ListSessions', {
  success: Schema.mutable(
    Schema.Array(
      Schema.Struct({
        current: Schema.Boolean,
        id: Schema.String,
        ipAddress: Schema.NullOr(Schema.String),
        lastActiveAt: Schema.Date,
        userAgent: Schema.NullOr(Schema.String),
      })
    )
  ),
}).middleware(Auth)

export const HasPasskey = Rpc.make('HasPasskey', {
  error: TooManyRequests,
  payload: {
    email: Schema.String.check(
      Schema.isPattern(z.regexes.email),
      Schema.isMaxLength(254)
    ),
  },
  success: Schema.Boolean,
}).annotate(RateLimit, {
  by: 'ip',
  key: 'has-passkey',
  limit: 20,
  window: '1 hour',
})

export const GetUserCount = Rpc.make('GetUserCount', {
  success: Schema.Number,
}).annotate(LogPayload, true)

export const AccountRpcs = RpcGroup.make(
  RevokeSession,
  ListSessions,
  HasPasskey,
  GetUserCount
).middleware(RequestLog)
