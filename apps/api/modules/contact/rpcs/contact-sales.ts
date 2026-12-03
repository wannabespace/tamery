import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { OptionalAuth, RateLimit } from '../../../rpc/middleware'
import { Message } from './contact-support'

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
