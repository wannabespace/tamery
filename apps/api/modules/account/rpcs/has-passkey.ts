import { RpcDefect } from '@tamery/shared/rpc'
import { Email } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { IpRateLimit, RateLimit } from '../../../rpc/middleware'

export const HasPasskey = Rpc.make('HasPasskey', {
  defect: RpcDefect,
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
