import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, OptionalAuth, RequestLog, RateLimit } from '../../rpc/middleware'

const Message = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(4000)
)

export const ContactSupport = Rpc.make('ContactSupport', {
  error: TooManyRequests,
  payload: { message: Message },
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'contact',
    limit: 5,
    window: '1 hour',
  })

export const ContactSales = Rpc.make('ContactSales', {
  error: TooManyRequests,
  payload: {
    email: Schema.String.check(
      Schema.isPattern(z.regexes.email),
      Schema.isMaxLength(254)
    ),
    message: Message,
  },
})
  .middleware(OptionalAuth)
  .annotate(RateLimit, {
    by: 'ip',
    key: 'contact-sales',
    limit: 5,
    window: '1 hour',
  })

export const ContactRpcs = RpcGroup.make(
  ContactSupport,
  ContactSales
).middleware(RequestLog)
