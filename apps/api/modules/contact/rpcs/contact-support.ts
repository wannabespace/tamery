import { TooManyRequests } from '@tamery/shared/errors/http'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit } from '../../../rpc/middleware'
import { Message } from './schemas'

export const ContactSupport = Rpc.make('ContactSupport', {
  error: TooManyRequests,
  payload: { message: Message },
})
  .middleware(Auth)
  .annotate(RateLimit, {
    by: 'user',
    key: 'contact',
    limit: 5,
    window: '1 hour',
  })
