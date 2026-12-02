import { TooManyRequests } from '@tamery/shared/errors/http'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, RequestLog } from '../../rpc/middleware'
import type { revokeSession } from './routers/account/revoke-session'
import type { sessions } from './routers/account/sessions'
import type { hasPasskey } from './routers/has-passkey'
import type { userCount } from './routers/user-count'

export const RevokeSessionPayload = Schema.Struct({ id: Schema.String })

export const HasPasskeyPayload = Schema.Struct({
  email: Schema.String.check(
    Schema.isPattern(z.regexes.email),
    Schema.isMaxLength(254)
  ),
})

export const AccountRpcs = RpcGroup.make(
  Rpc.make('account.revokeSession', {
    payload: RevokeSessionPayload,
    success: Output<Handled<typeof revokeSession>>(),
  }).middleware(Auth),
  Rpc.make('account.sessions', {
    success: Output<Handled<typeof sessions>>(),
  }).middleware(Auth),
  Rpc.make('hasPasskey', {
    error: TooManyRequests,
    payload: HasPasskeyPayload,
    success: Output<Handled<typeof hasPasskey>>(),
  }),
  Rpc.make('userCount', {
    success: Output<Handled<typeof userCount>>(),
  })
).middleware(RequestLog)
