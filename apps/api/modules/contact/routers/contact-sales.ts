import { Effect } from 'effect'

import { RequestInfo } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { Contact } from '../contact'
import type { ContactSalesPayload } from '../rpcs'

export const contactSales = Effect.fn('contactSales')(function* contactSales(
  input: typeof ContactSalesPayload.Type
) {
  const info = yield* RequestInfo
  yield* rateLimit({
    key: `contact-sales:${info.clientIp ?? 'unknown'}`,
    limit: 5,
    window: '1 hour',
  })
  const service = yield* Contact
  const sent = yield* service.sendSales(input.email, input.message)

  if (!sent) {
    info.log({ warning: 'Resend is not configured' })
  }
})
