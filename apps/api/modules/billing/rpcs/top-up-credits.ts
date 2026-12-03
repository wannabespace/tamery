import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { BadRequest, InternalError } from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'
import { TopUpAmount } from './set-auto-top-up'

export const CheckoutUrl = Schema.Struct({ url: Schema.String })

export const TopUpCredits = Rpc.make('TopUpCredits', {
  error: Schema.Union([
    BadRequest,
    InternalError,
    MissingPermission,
    StripeNotConfigured,
  ]),
  payload: {
    amount: TopUpAmount,
    cancelUrl: Schema.String,
    successUrl: Schema.String,
  },
  success: CheckoutUrl,
}).middleware(Permissions)
