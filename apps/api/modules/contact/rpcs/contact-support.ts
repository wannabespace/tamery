import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, RateLimit, UserRateLimit } from '../../../rpc/middleware'
import { Message } from './schemas'

export const ContactSupport = Rpc.make('ContactSupport', {
  defect: RpcDefect,
  payload: { message: Message },
})
  .middleware(UserRateLimit)
  .middleware(Auth)
  .annotate(RateLimit, {
    key: 'contact',
    limit: 5,
    window: '1 hour',
  })
