import { AutoTopUpNeedsCard } from '@tamery/shared/errors/billing'
import { BadRequest, Forbidden } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'
import { TopUpAmount } from './schemas'

export const SetAutoTopUp = Rpc.make('SetAutoTopUp', {
  error: Schema.Union([AutoTopUpNeedsCard, BadRequest, Forbidden]),
  payload: {
    amount: Schema.optionalKey(TopUpAmount),
    enabled: Schema.optionalKey(Schema.Boolean),
    threshold: Schema.optionalKey(
      Schema.Int.check(Schema.isGreaterThanOrEqualTo(0))
    ),
  },
  success: Schema.Struct({ charging: Schema.Boolean }),
}).middleware(Permissions)
