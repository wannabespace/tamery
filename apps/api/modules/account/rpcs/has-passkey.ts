import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'
import { z } from 'zod'

import { RateLimit } from '../../../rpc/middleware'

export const HasPasskey = Rpc.make('HasPasskey', {
  error: TooManyRequests,
  payload: {
    email: Schema.String.check(
      Schema.isPattern(z.regexes.email),
      Schema.isMaxLength(254)
    ),
  },
  success: Schema.Boolean,
}).annotate(RateLimit, {
  by: 'ip',
  key: 'has-passkey',
  limit: 20,
  window: '1 hour',
})
