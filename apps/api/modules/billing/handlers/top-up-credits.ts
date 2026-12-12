import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { CREDIT_TOP_UP, topUpChargeCents } from '@tamery/shared/billing/credits'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { InternalError } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'
import { requirePermission } from '~/rpc/permissions'

import { checkBillingDestinations } from '../billing-destination'
import { CREDITS_PAYMENT_KIND } from '../credits'
import { getStripeCustomerId } from '../customer'

export const topUpCreditsHandler = BillingRpcs.toLayerHandler(
  'TopUpCredits',
  Effect.gen(function* makeTopUpCredits() {
    const db = yield* Db
    const stripe = yield* Stripe
    return (input) =>
      Effect.gen(function* topUp() {
        const { user } = yield* CurrentSession
        yield* checkBillingDestinations(input.cancelUrl, input.successUrl)
        yield* requirePermission('ai.credits.buy')
        if (!stripe) {
          return yield* new StripeNotConfigured()
        }
        const customer = yield* getStripeCustomerId(db, stripe, user.id)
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
                userId: user.id,
              },
              setup_future_usage: 'off_session',
            },
            success_url: input.successUrl,
          })
        )
        if (!session.url) {
          return yield* new InternalError({
            message: 'Failed to create checkout session',
          })
        }
        return { url: session.url }
      }).pipe(Db.orDie)
  })
)
