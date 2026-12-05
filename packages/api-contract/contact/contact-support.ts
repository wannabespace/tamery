import { Auth, RateLimit, UserRateLimit } from '../middleware'
import { makeRpc } from '../rpc'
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
