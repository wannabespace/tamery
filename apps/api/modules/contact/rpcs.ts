import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, OptionalAuth, RequestLog } from '../../rpc/middleware'

const Message = Schema.String.check(
  Schema.isMinLength(1),
  Schema.isMaxLength(4000)
)

export const ContactSupport = Rpc.make('ContactSupport', {
  error: TooManyRequests,
  payload: { message: Message },
}).middleware(Auth)

export const ContactSales = Rpc.make('ContactSales', {
  error: TooManyRequests,
  payload: {
    email: Schema.String.check(
      Schema.isPattern(z.regexes.email),
      Schema.isMaxLength(254)
    ),
    message: Message,
  },
}).middleware(OptionalAuth)

export const ContactRpcs = RpcGroup.make(
  ContactSupport,
  ContactSales
).middleware(RequestLog)
