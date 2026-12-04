import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { BadRequest, InternalError } from '@tamery/shared/errors/http'
import { MissingPermission } from '@tamery/shared/errors/permissions'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions } from '../../../rpc/middleware'
import { CheckoutUrl, TopUpAmount } from './schemas'

export const TopUpCredits = Rpc.make('TopUpCredits', {
  defect: RpcDefect,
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
