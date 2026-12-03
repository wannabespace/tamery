import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'

export const Message = Schema.String.check(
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
