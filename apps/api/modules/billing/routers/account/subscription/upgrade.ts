import { subscriptions, users } from '@tamery/db/schema'
import { PRO_TRIAL_DAYS } from '@tamery/shared/credits'
import {
  CheckoutTimedOut,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import { Conflict, InternalError } from '@tamery/shared/errors/http'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'
import { CurrentSession } from '~/rpc/context'

import { getStripeCustomerId } from '../../../customer'
import { STRIPE_UNDER_LOCK, underLock } from '../../../lock'
import { stripePrices } from '../../../prices'
import type { SubscriptionUpgradePayload } from '../../../rpcs'
import { Subscriptions, tamerySubscriptions } from '../../../subscription'
import { checkBillingDestinations } from './billing-destination'

const DEFAULT_TEAM_SEATS = 2

export const upgrade = Effect.fn(function* upgrade(
  input: typeof SubscriptionUpgradePayload.Type
) {
  const { user } = yield* CurrentSession
  const { successUrl, cancelUrl, isYearly, plan } = input
  yield* checkBillingDestinations(cancelUrl, successUrl)
  const client = yield* Stripe

  if (!client) {
    return yield* new StripeNotConfigured()
  }

  const priceId = stripePrices(yield* ApiConfig).getId(
    plan,
    isYearly ? 'yearly' : 'monthly'
  )

  if (!priceId) {
    return yield* new InternalError({
      message: 'Stripe price is not configured',
    })
  }

  const db = yield* Db
  const subscriptionService = yield* Subscriptions
  const customerId = yield* getStripeCustomerId(db, client, user.id)

  // WARN(race): The row lock serializes a user's checkouts, so two tabs cannot pay for two plans.
  return yield* underLock(
    db,
    Effect.gen(function* checkout() {
      yield* db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, user.id))
        .for('update')

      const subscription = yield* subscriptionService.get(user.id)

      if (subscription?.userId === user.id) {
        return yield* new Conflict({
          message: 'You already have a plan. Change it in the billing portal.',
        })
      }

      const [previous] = yield* db
        .select({ id: subscriptions.id })
        .from(subscriptions)
        .where(and(eq(subscriptions.userId, user.id), tamerySubscriptions))
        .limit(1)

      const session = yield* Effect.promise(async () => {
        const open = await client.checkout.sessions.list(
          { customer: customerId, status: 'open' },
          STRIPE_UNDER_LOCK
        )

        // WARN(contract): Expires subscription checkouts only: the same customer's open AI credits checkout must survive.
        await Promise.all(
          open.data
            .filter(({ mode }) => mode === 'subscription')
            .map(({ id }) =>
              client.checkout.sessions.expire(id, {}, STRIPE_UNDER_LOCK)
            )
        )

        return client.checkout.sessions.create(
          {
            cancel_url: cancelUrl,
            customer: customerId,
            line_items: [
              {
                price: priceId,
                ...(plan === 'team'
                  ? {
                      adjustable_quantity: { enabled: true, minimum: 1 },
                      quantity: DEFAULT_TEAM_SEATS,
                    }
                  : { quantity: 1 }),
              },
            ],
            metadata: {
              userId: user.id,
            },
            mode: 'subscription',
            subscription_data: {
              metadata: {
                userId: user.id,
              },
              ...(!previous && { trial_period_days: PRO_TRIAL_DAYS }),
            },
            success_url: successUrl,
          },
          STRIPE_UNDER_LOCK
        )
      })

      if (!session.url) {
        return yield* new InternalError({
          message: 'Failed to create checkout session',
        })
      }

      return { url: session.url }
    })
  ).pipe(Effect.catchTag('LockTimedOut', () => new CheckoutTimedOut()))
})
