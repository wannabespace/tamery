import { makeRpc } from '@tamery/shared/rpc'

import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { Message } from './schemas'

export const ContactSupport = makeRpc('ContactSupport', {
  payload: { message: Message },
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'contact',
    limit: 5,
    window: '1 hour',
  })
