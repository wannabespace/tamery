import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { LogPayload } from '~/rpc/middleware'

import { Auth, RequestLog } from '../../rpc/middleware'

export const RevokeSessionPayload = Schema.Struct({ id: Schema.String })

export const HasPasskeyPayload = Schema.Struct({
  email: Schema.String.check(
    Schema.isPattern(z.regexes.email),
    Schema.isMaxLength(254)
  ),
})

export const AccountSession = Schema.Struct({
  current: Schema.Boolean,
  id: Schema.String,
  ipAddress: Schema.NullOr(Schema.String),
  lastActiveAt: Schema.Date,
  userAgent: Schema.NullOr(Schema.String),
})

export const AccountRpcs = RpcGroup.make(
  Rpc.make('RevokeSession', {
    payload: RevokeSessionPayload,
  }).middleware(Auth),
  Rpc.make('ListSessions', {
    success: Schema.mutable(Schema.Array(AccountSession)),
  }).middleware(Auth),
  Rpc.make('HasPasskey', {
    error: TooManyRequests,
    payload: HasPasskeyPayload,
    success: Schema.Boolean,
  }),
  Rpc.make('GetUserCount', {
    success: Schema.Number,
  }).annotate(LogPayload, true)
).middleware(RequestLog)
