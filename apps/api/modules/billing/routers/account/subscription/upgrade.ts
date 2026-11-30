import { subscriptions, users } from '@tamery/db/schema'
import { PRO_TRIAL_DAYS } from '@tamery/shared/credits'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { and, eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { getStripeCustomerId } from '../../../customer'
import { STRIPE_UNDER_LOCK, underLock } from '../../../lock'
import { stripePrices } from '../../../prices'
import { Subscriptions, tamerySubscriptions } from '../../../subscription'
import { billingDestination } from './billing-destination'

const DEFAULT_TEAM_SEATS = 2

export const upgrade = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      cancelUrl: billingDestination,
      isYearly: Schema.optionalKey(Schema.Boolean),
      plan: Schema.Literals(['pro', 'team']).pipe(
        Schema.withDecodingDefaultKey(Effect.succeed('pro' as const))
      ),
      returnUrl: Schema.String,
      successUrl: billingDestination,
    })
  )
  .errors({
    CONFLICT: {
      message: 'You already have a plan. Change it in the billing portal.',
    },
    GATEWAY_TIMEOUT: {
      message: 'Checkout took too long to open. Try again in a moment.',
    },
    INTERNAL_SERVER_ERROR: { message: 'Failed to create checkout session' },
  })
  .effect(function* upgradeHandler({ context, errors, input }) {
    const client = yield* Stripe

    if (!client) {
      return yield* Effect.fail(new StripeNotConfigured())
    }

    const { successUrl, cancelUrl, isYearly, plan } = input

    const priceId = stripePrices(yield* ApiConfig).getId(
      plan,
      isYearly ? 'yearly' : 'monthly'
    )

    if (!priceId) {
      return yield* Effect.fail(
        errors.INTERNAL_SERVER_ERROR({
          message: 'Stripe price is not configured',
        })
      )
    }

    const db = yield* Db
    const subscriptionService = yield* Subscriptions

    // WARN: The row lock serializes a user's checkouts, so two tabs cannot pay for two plans.
    return yield* underLock(
      db,
      Effect.gen(function* checkout() {
        yield* db.use((query) =>
          query
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, context.user.id))
            .for('update')
        )

        const subscription = yield* subscriptionService.get(context.user.id)

        if (subscription?.userId === context.user.id) {
          return yield* Effect.fail(errors.CONFLICT())
        }

        const [previous] = yield* db.use((query) =>
          query
            .select({ id: subscriptions.id })
            .from(subscriptions)
            .where(
              and(
                eq(subscriptions.userId, context.user.id),
                tamerySubscriptions
              )
            )
            .limit(1)
        )

        const customerId = yield* getStripeCustomerId(
          db,
          client,
          context.user.id,
          STRIPE_UNDER_LOCK
        )

        const session = yield* Effect.promise(async () => {
          const open = await client.checkout.sessions.list(
            { customer: customerId, status: 'open' },
            STRIPE_UNDER_LOCK
          )

          // WARN: Keep payment mode: an open AI credits checkout is the same customer's.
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
                userId: context.user.id,
              },
              mode: 'subscription',
              subscription_data: {
                metadata: {
                  userId: context.user.id,
                },
                ...(!previous && { trial_period_days: PRO_TRIAL_DAYS }),
              },
              success_url: successUrl,
            },
            STRIPE_UNDER_LOCK
          )
        })

        if (!session.url) {
          return yield* Effect.fail(errors.INTERNAL_SERVER_ERROR())
        }

        return { url: session.url }
      })
    ).pipe(
      Effect.catchTag('LockTimedOut', () =>
        Effect.fail(errors.GATEWAY_TIMEOUT())
      )
    )
  })
