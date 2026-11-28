import { db } from '@tamery/db'
import { users } from '@tamery/db/schema'
import { type } from 'arktype'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { env } from '~/env'
import { Stripe } from '~/lib/stripe-service'
import { authMiddleware, orpc } from '~/orpc'

import { getSubscription } from '../../../subscription'
import { billingDestination } from './billing-destination'

export const billingPortal = orpc
  .use(authMiddleware)
  .input(
    type({
      'changePlan?': 'boolean',
      returnUrl: billingDestination,
    })
  )
  .errors({
    INTERNAL_SERVER_ERROR: { message: 'Stripe is not configured' },
    NOT_FOUND: { message: 'No customer found' },
  })
  .effect(function* billingPortalHandler({ context, errors, input }) {
    const stripe = yield* Stripe

    if (!stripe) {
      return yield* Effect.fail(errors.INTERNAL_SERVER_ERROR())
    }

    const [user] = yield* Effect.promise(() =>
      db.select().from(users).where(eq(users.id, context.user.id)).limit(1)
    )

    const customer = user?.stripeCustomerId

    if (!(user && customer)) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const subscription = input.changePlan
      ? yield* getSubscription(user.id)
      : null

    const portalSession = yield* Effect.promise(() =>
      stripe.billingPortal.sessions.create({
        // The account's default portal lists other products' prices too.
        ...(env.STRIPE_PORTAL_CONFIGURATION_ID && {
          configuration: env.STRIPE_PORTAL_CONFIGURATION_ID,
        }),
        customer,
        return_url: input.returnUrl,
        ...(subscription?.userId === user.id &&
          subscription.stripeSubscriptionId && {
            flow_data: {
              subscription_update: {
                subscription: subscription.stripeSubscriptionId,
              },
              type: 'subscription_update',
            },
          }),
      })
    )

    return { url: portalSession.url }
  })
