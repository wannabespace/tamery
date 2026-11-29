import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect, Schema } from 'effect'

import { emailAddress } from '~/lib/email-address'
import { redis } from '~/lib/redis'
import { optionalAuthMiddleware, orpc } from '~/orpc'

import { Contact } from '../contact'
import { message } from './message'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 5,
  prefix: 'contact-sales:',
  window: 60 * 60 * 1000,
})

export const contactSales = orpc
  .use(optionalAuthMiddleware)
  .use(
    ratelimit({
      key: ({ context }) => context.headers.get(CLIENT_IP_HEADER) ?? 'unknown',
      limiter,
    })
  )
  .input(Schema.Struct({ email: emailAddress, message }))
  .effect(function* contactSalesHandler({ context, input }) {
    const sent = yield* Effect.andThen(Contact, (service) =>
      service.sendSales(input.email, input.message)
    )

    if (!sent) {
      context.addLogData({ warning: 'Resend is not configured' })
    }
  })
