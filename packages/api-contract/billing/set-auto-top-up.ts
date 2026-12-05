import { AutoTopUpNeedsCard } from '@tamery/shared/errors/billing'
import { BadRequest, Forbidden } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

import { Permissions } from '../middleware'
import { makeRpc } from '../rpc'
import { TopUpAmount } from './schemas'

export const SetAutoTopUp = makeRpc('SetAutoTopUp', {
  error: Schema.Union([AutoTopUpNeedsCard, BadRequest, Forbidden]),
  payload: {
    amount: Schema.optional(TopUpAmount),
    enabled: Schema.optional(Schema.Boolean),
    threshold: Schema.optional(
      Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    ),
  },
  success: Schema.Struct({ charging: Schema.Boolean }),
}).middleware(Permissions)
