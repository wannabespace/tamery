import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { RateLimit } from '../../../rpc/middleware'
import { Email } from '../../../rpc/schemas'

export const HasPasskey = Rpc.make('HasPasskey', {
  error: TooManyRequests,
  payload: {
    email: Email,
  },
  success: Schema.Boolean,
}).annotate(RateLimit, {
  by: 'ip',
  key: 'has-passkey',
  limit: 20,
  window: '1 hour',
})
