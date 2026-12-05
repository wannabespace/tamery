import {
  CheckoutTimedOut,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import { BadRequest, Conflict, InternalError } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { CheckoutUrl, SubscriptionPlan } from './schemas'

export const UpgradeSubscription = makeRpc('UpgradeSubscription', {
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
