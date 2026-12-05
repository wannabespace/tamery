import { CREDIT_TOP_UP } from '@tamery/shared/billing/credits'
import { Schema } from 'effect'

export const UsageQuota = Schema.NullOr(
  Schema.Struct({
    max: Schema.Number,
    resetAt: Schema.Date,
    used: Schema.Number,
  })
)

export const SubscriptionPlan = Schema.Literals(['pro', 'team'])

export const TopUpAmount = Schema.Int.check(
  Schema.isBetween({ maximum: CREDIT_TOP_UP.max, minimum: CREDIT_TOP_UP.min })
)

export const CheckoutUrl = Schema.Struct({ url: Schema.String })
