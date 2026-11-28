import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/credits'
import { type } from 'arktype'
import { Effect } from 'effect'

import { getStripeCustomerId } from '~/lib/stripe'
import { Stripe } from '~/lib/stripe-service'
import { orpc, permissionsMiddleware, permix } from '~/orpc'

import { CREDITS_PAYMENT_KIND } from '../../../credits'
import { billingDestination } from '../subscription/billing-destination'

export const topUp = orpc
  .use(permissionsMiddleware)
  .use(permix.checkMiddleware('ai.credits.buy'))
  .input(
    type({
      amount: type.number
        .divisibleBy(1)
        .atLeast(CREDIT_TOP_UP.min)
        .atMost(CREDIT_TOP_UP.max),
      cancelUrl: billingDestination,
      successUrl: billingDestination,
    })
  )
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Stripe is not configured' },
  })
  .effect(function* topUpHandler({ context, errors, input }) {
    const stripe = yield* Stripe
    if (!stripe) {
      return yield* Effect.fail(errors.INTERNAL_SERVER_ERROR())
    }
    const metadata = {
      amount: String(input.amount),
      automatic: 'false',
      kind: CREDITS_PAYMENT_KIND,
      userId: context.user.id,
    }
    const session = yield* Effect.promise(async () =>
      stripe.checkout.sessions.create({
        cancel_url: input.cancelUrl,
        customer: await getStripeCustomerId(stripe, context.user.id),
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
        metadata,
        mode: 'payment',
        // Saves the card for auto top-up, which charges it off session.
        payment_intent_data: { metadata, setup_future_usage: 'off_session' },
        success_url: input.successUrl,
      })
    )
    if (!session.url) {
      return yield* Effect.fail(
        errors.INTERNAL_SERVER_ERROR({
          message: 'Failed to create checkout session',
        })
      )
    }
    return { url: session.url }
  })
