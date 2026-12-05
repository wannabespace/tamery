import { makeRpc } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'

import { IpRateLimit, OptionalAuth, RateLimit } from '../middleware'
import { Message } from './schemas'

export const ContactSales = makeRpc('ContactSales', {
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
