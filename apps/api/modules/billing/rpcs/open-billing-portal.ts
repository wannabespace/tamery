import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { CheckoutUrl } from './top-up-credits'

export const OpenBillingPortal = Rpc.make('OpenBillingPortal', {
  error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
  payload: { changePlan: Schema.Boolean, returnUrl: Schema.String },
  success: CheckoutUrl,
}).middleware(Auth)
