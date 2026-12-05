import { makeRpc } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { IpRateLimit, RateLimit } from '../middleware'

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
