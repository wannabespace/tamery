import { BillingRpcs } from '@tamery/api-contract/billing'
import { CurrentSession } from '@tamery/api-contract/context'
import { users } from '@tamery/db/schema'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { NotFound } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { checkBillingDestinations } from '../billing-destination'
import { Subscriptions } from '../subscription'

export const openBillingPortalHandler = BillingRpcs.toLayerHandler(
  'OpenBillingPortal',
  Effect.gen(function* makeOpenBillingPortal() {
    const config = yield* ApiConfig
    const db = yield* Db
    const stripe = yield* Stripe
    const subscriptions = yield* Subscriptions
    return (input) =>
      Effect.gen(function* billingPortal() {
        const session = yield* CurrentSession
        yield* checkBillingDestinations(input.returnUrl)
        if (!stripe) {
          return yield* new StripeNotConfigured()
        }
        const [user] = yield* db
          .select()
          .from(users)
          .where(eq(users.id, session.user.id))
          .limit(1)
        const customer = user?.stripeCustomerId
        if (!(user && customer)) {
          return yield* new NotFound({ message: 'No customer found' })
        }
        const subscription = input.changePlan
          ? yield* subscriptions.get(user.id)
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
      }).pipe(Db.orDie)
  })
)
