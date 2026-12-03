import { TooManyRequests } from '@tamery/shared/errors/http'
import { Rpc } from 'effect/rpc'

import { OptionalAuth, RateLimit } from '../../../rpc/middleware'
import { Email } from '../../../rpc/schemas'
import { Message } from './schemas'

export const ContactSales = Rpc.make('ContactSales', {
  error: TooManyRequests,
  payload: {
    email: Email,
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
