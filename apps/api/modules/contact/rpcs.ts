import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, OptionalAuth, RequestLog } from '../../rpc/middleware'

const Message = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(4000)
)

export const ContactPayload = Schema.Struct({ message: Message })

export const ContactSalesPayload = Schema.Struct({
  email: Schema.String.check(
    Schema.isPattern(z.regexes.email),
    Schema.isMaxLength(254)
  ),
  message: Message,
})

export const ContactRpcs = RpcGroup.make(
  Rpc.make('ContactSupport', {
    error: TooManyRequests,
    payload: ContactPayload,
  }).middleware(Auth),
  Rpc.make('ContactSales', {
    error: TooManyRequests,
    payload: ContactSalesPayload,
  }).middleware(OptionalAuth)
).middleware(RequestLog)
