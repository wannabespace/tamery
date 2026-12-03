import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'

export const SubscriptionPlan = Schema.Literals(['pro', 'team'])

const SubscriptionStatus = Schema.NullOr(Schema.String)

export const ListSubscriptions = Rpc.make('ListSubscriptions', {
  success: Schema.mutable(
    Schema.Array(
      Schema.Union([
        Schema.Struct({
          assignableSeats: Schema.Number,
          cancelAt: Schema.NullOr(Schema.Date),
          cancelAtPeriodEnd: Schema.NullOr(Schema.Boolean),
          id: Schema.String,
          isOwner: Schema.Literal(true),
          period: Schema.Literals(['monthly', 'yearly']),
          periodEnd: Schema.NullOr(Schema.Date),
          periodStart: Schema.NullOr(Schema.Date),
          plan: SubscriptionPlan,
          price: Schema.Number,
          seats: Schema.Number,
          status: SubscriptionStatus,
          trialEnd: Schema.NullOr(Schema.Date),
          trialStart: Schema.NullOr(Schema.Date),
        }),
        Schema.Struct({
          isOwner: Schema.Literal(false),
          plan: SubscriptionPlan,
          status: SubscriptionStatus,
        }),
      ])
    )
  ),
}).middleware(Auth)
