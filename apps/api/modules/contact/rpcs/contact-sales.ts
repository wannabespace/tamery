import { Rpc } from 'effect/rpc'

import { IpRateLimit, OptionalAuth, RateLimit } from '../../../rpc/middleware'
import { Email } from '../../../rpc/schemas'
import { Message } from './schemas'

export const ContactSales = Rpc.make('ContactSales', {
  payload: {
    email: Email,
    message: Message,
  },
})
  .middleware(OptionalAuth)
  .middleware(IpRateLimit)
  .annotate(RateLimit, {
    key: 'contact-sales',
    limit: 5,
    window: '1 hour',
  })
