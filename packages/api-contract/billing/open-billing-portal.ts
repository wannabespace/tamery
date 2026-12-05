import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { CheckoutUrl } from './schemas'

export const OpenBillingPortal = makeRpc('OpenBillingPortal', {
  error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
  payload: { changePlan: Schema.Boolean, returnUrl: Schema.String },
  success: CheckoutUrl,
}).middleware(Auth)
