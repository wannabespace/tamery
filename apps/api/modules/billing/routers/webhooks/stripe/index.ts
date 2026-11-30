import { subscriptions } from '@tamery/db/schema'
import { sanitizeLogData } from '@tamery/shared/sanitize-log'
import { and, eq } from 'drizzle-orm'
import { Cause, Effect } from 'effect'
import type StripeClient from 'stripe'

import { Emails } from '~/lib/resend'
import { orpc } from '~/orpc'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import type { Stripe } from '~/platform/stripe'

import type { Credits } from '../../../credits'
import { stripePrices } from '../../../prices'
import { Subscriptions, tamerySubscriptions } from '../../../subscription'
import { CREDIT_PAYMENT_EVENTS, creditPayments } from './credit-payments'
import { validateRequest } from './validate'

const SUBSCRIPTION_EVENTS = new Set<StripeClient.Event.Type>([
  'customer.subscription.created',
  'customer.subscription.deleted',
  'customer.subscription.updated',
])

const isTamerySubscription = Effect.fn(function* isTamerySubscription(
  subscription: StripeClient.Subscription
) {
  const prices = stripePrices(yield* ApiConfig)
  if (subscription.items.data.some((item) => prices.getPlan(item.price.id))) {
    return true
  }

  const db = yield* Db
  const [existing] = yield* db.use((query) =>
    query
      .select({ id: subscriptions.id })
      .from(subscriptions)
      .where(
        and(
          eq(subscriptions.stripeSubscriptionId, subscription.id),
          tamerySubscriptions
        )
      )
      .limit(1)
  )

  return Boolean(existing)
})

const alert = Effect.fn(function* alert(eventType: string, error: unknown) {
  const { ALERTS_EMAIL: to } = yield* ApiConfig
  const emails = yield* Emails
  if (to) {
    yield* emails.send({
      props: {
        service: 'Stripe',
        text: JSON.stringify(sanitizeLogData(error), null, 2),
      },
      subject: `Alert from Stripe: ${eventType}`,
      template: 'Alert',
      to,
    })
  }
})

export const stripe = orpc
  .errors({
    BAD_REQUEST: { message: 'Stripe event not found' },
    INTERNAL_SERVER_ERROR: {},
    UNAUTHORIZED: { message: 'Invalid Stripe signature' },
  })
  .effect(function* stripeHandler({ context, errors }) {
    const event = yield* validateRequest(context.request)

    if (!event) {
      return yield* Effect.fail(errors.UNAUTHORIZED())
    }

    const { object } = event.data
    const subscription =
      SUBSCRIPTION_EVENTS.has(event.type) && object.object === 'subscription'
        ? object
        : null

    if (!(subscription || CREDIT_PAYMENT_EVENTS.has(event.type))) {
      return yield* Effect.fail(errors.BAD_REQUEST())
    }

    return yield* Effect.gen(function* handleEvent() {
      if (subscription && !(yield* isTamerySubscription(subscription))) {
        return true
      }

      const handle: Effect.Effect<
        void,
        Error,
        Credits | Stripe | Subscriptions
      > = subscription
        ? Effect.andThen(Subscriptions, (service) =>
            service.sync(subscription.id)
          )
        : creditPayments(event)

      yield* handle.pipe(
        Effect.tapCause((cause) => alert(event.type, Cause.squash(cause)))
      )

      context.addLogData({
        stripeEvent: { id: event.id, type: event.type },
      })

      return true
    }).pipe(
      Effect.catchCause((cause) => {
        const error = Cause.squash(cause)
        return Effect.fail(
          errors.INTERNAL_SERVER_ERROR({
            message: error instanceof Error ? error.message : 'Unknown error',
          })
        )
      })
    )
  })
