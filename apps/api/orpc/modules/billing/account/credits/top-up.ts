import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/credits'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { Effect, Schema } from 'effect'

import { CREDITS_PAYMENT_KIND } from '~/modules/billing/credits'
import { getStripeCustomerId } from '~/modules/billing/customer'
import { orpc, permissionsMiddleware } from '~/orpc'
import { requirePermission } from '~/orpc/permissions'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { billingDestination } from '../subscription/billing-destination'
import { topUpAmount } from './amount'

export const topUp = orpc
  .use(permissionsMiddleware)
  .input(
    Schema.Struct({
      amount: topUpAmount,
      cancelUrl: billingDestination,
      successUrl: billingDestination,
    })
  )
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Failed to create checkout session' },
  })
  .effect(function* topUpHandler({ context, errors, input }) {
    yield* requirePermission('ai.credits.buy')
    const stripe = yield* Stripe
    if (!stripe) {
      return yield* Effect.fail(new StripeNotConfigured())
    }
    const customer = yield* getStripeCustomerId(
      yield* Db,
      stripe,
      context.user.id
    )
    const session = yield* Effect.promise(() =>
      stripe.checkout.sessions.create({
        cancel_url: input.cancelUrl,
        customer,
        line_items: [
          {
            price_data: {
              currency: 'usd',
              product_data: {
                name: `Tamery AI credits, including a ${CREDIT_TOP_UP.fee * 100}% fee`,
              },
              unit_amount: topUpChargeCents(input.amount),
            },
            quantity: 1,
          },
        ],
        invoice_creation: { enabled: true },
        mode: 'payment',
        payment_intent_data: {
          metadata: {
            amount: String(input.amount),
            kind: CREDITS_PAYMENT_KIND,
            userId: context.user.id,
          },
          setup_future_usage: 'off_session',
        },
        success_url: input.successUrl,
      })
    )
    if (!session.url) {
      return yield* Effect.fail(errors.INTERNAL_SERVER_ERROR())
    }
    return { url: session.url }
  })
