import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { IpRateLimit, RateLimit } from '../../../rpc/middleware'
import { Email } from '../../../rpc/schemas'

export const HasPasskey = Rpc.make('HasPasskey', {
  payload: {
    email: Email,
  },
  success: Schema.Boolean,
})
  .middleware(IpRateLimit)
  .annotate(RateLimit, {
    key: 'has-passkey',
    limit: 20,
    window: '1 hour',
  })
