import { users } from '@tamery/db/schema'
import { StripeNotConfigured } from '@tamery/shared/errors/billing'
import { NotFound } from '@tamery/shared/errors/http'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'
import { CurrentSession } from '~/rpc/context'

import type { SubscriptionBillingPortalPayload } from '../../../rpcs'
import { Subscriptions } from '../../../subscription'
import { checkBillingDestinations } from './billing-destination'

export const billingPortal = Effect.fn(function* billingPortal(
  input: typeof SubscriptionBillingPortalPayload.Type
) {
  const session = yield* CurrentSession
  yield* checkBillingDestinations(input.returnUrl)
  const stripe = yield* Stripe
  const config = yield* ApiConfig

  if (!stripe) {
    return yield* new StripeNotConfigured()
  }

  const db = yield* Db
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
