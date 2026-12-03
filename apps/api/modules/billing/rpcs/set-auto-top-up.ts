import { CREDIT_TOP_UP } from '@tamery/shared/credits'
import { AutoTopUpNeedsCard } from '@tamery/shared/errors/billing'
import { BadRequest, Forbidden } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'

export const TopUpAmount = Schema.Int.check(
  Schema.isBetween({ maximum: CREDIT_TOP_UP.max, minimum: CREDIT_TOP_UP.min })
)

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
