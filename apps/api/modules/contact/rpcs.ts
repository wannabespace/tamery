import { TooManyRequests } from '@tamery/shared/errors/http'
import { Output } from '@tamery/shared/rpc'
import type { Handled } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc, RpcGroup } from 'effect/rpc'
import { z } from 'zod'

import { Auth, OptionalAuth, RequestLog } from '../../rpc/middleware'
import type * as handlers from './routers'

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
  Rpc.make('contact', {
    error: TooManyRequests,
    payload: ContactPayload,
    success: Output<Handled<typeof handlers.contact>>(),
  }).middleware(Auth),
  Rpc.make('contactSales', {
    error: TooManyRequests,
    payload: ContactSalesPayload,
    success: Output<Handled<typeof handlers.contactSales>>(),
  }).middleware(OptionalAuth)
).middleware(RequestLog)
