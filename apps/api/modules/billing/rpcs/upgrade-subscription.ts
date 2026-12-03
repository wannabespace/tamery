import {
  CheckoutTimedOut,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import { BadRequest, Conflict, InternalError } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SubscriptionPlan } from './list-subscriptions'
import { CheckoutUrl } from './top-up-credits'

export const UpgradeSubscription = Rpc.make('UpgradeSubscription', {
  error: Schema.Union([
    BadRequest,
    CheckoutTimedOut,
    Conflict,
    InternalError,
    StripeNotConfigured,
  ]),
  payload: {
    cancelUrl: Schema.String,
    isYearly: Schema.Boolean,
    plan: SubscriptionPlan,
    successUrl: Schema.String,
  },
  success: CheckoutUrl,
}).middleware(Auth)
