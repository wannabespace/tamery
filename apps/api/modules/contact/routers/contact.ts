import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { Effect } from 'effect'
import { z } from 'zod'

import { redis } from '~/lib/redis'
import { authMiddleware, orpc } from '~/orpc'

import { Contact } from '../contact'
import { message } from './message'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 5,
  prefix: 'contact:',
  window: 60 * 60 * 1000,
})

export const contact = orpc
  .use(authMiddleware)
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .input(z.object({ message }))
  .effect(function* contactHandler({ context, input }) {
    const emailData = yield* Effect.andThen(Contact, (service) =>
      service.send(context.user, input.message)
    )

    if (emailData === null) {
      context.addLogData({ warning: 'Resend is not configured' })
      return
    }

    context.addLogData({ emailData, emailSent: true })
  })
