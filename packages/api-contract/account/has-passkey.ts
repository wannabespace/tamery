import { Email } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { IpRateLimit, RateLimit } from '../middleware'
import { makeRpc } from '../rpc'

export const HasPasskey = makeRpc('HasPasskey', {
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
