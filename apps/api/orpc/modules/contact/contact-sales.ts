import { CLIENT_IP_HEADER } from '@tamery/shared/constants'
import { Effect } from 'effect'
import { z } from 'zod'

import { Contact } from '~/modules/contact/contact'
import { optionalAuthMiddleware, orpc, rateLimitMiddleware } from '~/orpc'

import { message } from './message'

export const contactSales = orpc
  .use(optionalAuthMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.headers.get(CLIENT_IP_HEADER) ?? 'unknown',
      limit: 5,
      prefix: 'contact-sales:',
      window: '1 hour',
    })
  )
  .input(z.object({ email: z.email().max(254), message }))
  .effect(function* contactSalesHandler({ context, input }) {
    const sent = yield* Effect.andThen(Contact, (service) =>
      service.sendSales(input.email, input.message)
    )

    if (!sent) {
      context.addLogData({ warning: 'Resend is not configured' })
    }
  })
