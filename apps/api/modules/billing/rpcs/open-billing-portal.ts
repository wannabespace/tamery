import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { BadRequest, NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { CheckoutUrl } from './schemas'

export const OpenBillingPortal = Rpc.make('OpenBillingPortal', {
  defect: RpcDefect,
  error: Schema.Union([BadRequest, NotFound, StripeNotConfigured]),
  payload: { changePlan: Schema.Boolean, returnUrl: Schema.String },
  success: CheckoutUrl,
}).middleware(Auth)
