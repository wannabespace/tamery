import { db } from '@tamery/db'
import { subscriptions, users } from '@tamery/db/schema'
import { PRO_TRIAL_DAYS } from '@tamery/shared/credits'
import { type } from 'arktype'
import { and, eq } from 'drizzle-orm'
import { Effect } from 'effect'

import {
  getStripeCustomerId,
  LOCK_TIMEOUT,
  STRIPE_UNDER_LOCK,
  stripePrices,
  underLock,
} from '~/lib/stripe'
import { Stripe } from '~/lib/stripe-service'
import { authMiddleware, orpc } from '~/orpc'

import { getSubscription, tamerySubscriptions } from '../../../subscription'
import { billingDestination } from './billing-destination'

const DEFAULT_TEAM_SEATS = 2

export const upgrade = orpc
  .use(authMiddleware)
  .input(
    type({
      cancelUrl: billingDestination,
      isYearly: 'boolean?',
      plan: '"pro" | "team" = "pro"',
      returnUrl: 'string',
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
    INTERNAL_SERVER_ERROR: { message: 'Stripe is not configured' },
  })
  .effect(function* upgradeHandler({ context, errors, input }) {
    const client = yield* Stripe

    if (!client) {
      return yield* Effect.fail(errors.INTERNAL_SERVER_ERROR())
    }

    const { successUrl, cancelUrl, isYearly, plan } = input

    const priceId = stripePrices.getId(plan, isYearly ? 'yearly' : 'monthly')

    if (!priceId) {
      return yield* Effect.fail(
        errors.INTERNAL_SERVER_ERROR({
          message: 'Stripe price is not configured',
        })
      )
    }

    // WARN: The row lock serializes a user's checkouts, so two tabs cannot pay for two plans.
    return yield* underLock(() =>
      db.transaction(async (tx) => {
        await tx.execute(LOCK_TIMEOUT)

        await tx
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, context.user.id))
          .for('update')

        const subscription = await Effect.runPromise(
          getSubscription(context.user.id)
        )

        if (subscription?.userId === context.user.id) {
          throw errors.CONFLICT()
        }

        const [previous] = await tx
          .select({ id: subscriptions.id })
          .from(subscriptions)
          .where(
            and(eq(subscriptions.userId, context.user.id), tamerySubscriptions)
          )
          .limit(1)

        const customerId = await getStripeCustomerId(
          client,
          context.user.id,
          tx,
          STRIPE_UNDER_LOCK
        )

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

        const session = await client.checkout.sessions.create(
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

        if (!session.url) {
          throw errors.INTERNAL_SERVER_ERROR({
            message: 'Failed to create checkout session',
          })
        }

        return { url: session.url }
      })
    ).pipe(
      Effect.catchTag('LockTimedOut', () =>
        Effect.fail(errors.GATEWAY_TIMEOUT())
      )
    )
  })
