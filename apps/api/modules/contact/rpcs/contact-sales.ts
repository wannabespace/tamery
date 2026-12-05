import { RpcDefect } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { IpRateLimit, OptionalAuth, RateLimit } from '../../../rpc/middleware'
import { Message } from './schemas'

export const ContactSales = Rpc.make('ContactSales', {
  defect: RpcDefect,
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
