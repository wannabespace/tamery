import { users } from '@tamery/db/schema'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { eq } from 'drizzle-orm'
import { Effect, Schema } from 'effect'

import { authMiddleware, orpc } from '~/orpc'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { Subscriptions } from '../../../subscription'
import { billingDestination } from './billing-destination'

export const billingPortal = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      changePlan: Schema.optionalKey(Schema.Boolean),
      returnUrl: billingDestination,
    })
  )
  .errors({
    NOT_FOUND: { message: 'No customer found' },
  })
  .effect(function* billingPortalHandler({ context, errors, input }) {
    const stripe = yield* Stripe
    const config = yield* ApiConfig

    if (!stripe) {
      return yield* Effect.fail(new StripeNotConfigured())
    }

    const db = yield* Db
    const [user] = yield* db.use((query) =>
      query.select().from(users).where(eq(users.id, context.user.id)).limit(1)
    )

    const customer = user?.stripeCustomerId

    if (!(user && customer)) {
      return yield* Effect.fail(errors.NOT_FOUND())
    }

    const subscription = input.changePlan
      ? yield* Effect.andThen(Subscriptions, (service) => service.get(user.id))
      : null

    const portalSession = yield* Effect.promise(() =>
      stripe.billingPortal.sessions.create({
        ...(config.STRIPE_PORTAL_CONFIGURATION_ID && {
          configuration: config.STRIPE_PORTAL_CONFIGURATION_ID,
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
