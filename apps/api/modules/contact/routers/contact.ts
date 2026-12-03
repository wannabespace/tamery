import { Effect } from 'effect'
import { z } from 'zod'

import { authMiddleware, orpc, keyedRateLimitMiddleware } from '~/orpc'

import { Contact } from '../contact'
import { message } from './message'

export const contact = orpc
  .use(authMiddleware)
  .use(
    keyedRateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 5,
      prefix: 'contact:',
      window: '1 hour',
    })
  )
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
