import { subscriptions } from '@tamery/db/schema'
import { and, eq } from 'drizzle-orm'
import { Cause, Effect } from 'effect'
import type StripeClient from 'stripe'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'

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

// WARN(contract): oRPC's error body, which Stripe's delivery log shows.
const errorResponse = (
  status: number,
  code: string,
  message: string,
  defined = true
) => Response.json({ json: { code, defined, message, status } }, { status })

const isTamerySubscription = Effect.fn(function* isTamerySubscription(
  subscription: StripeClient.Subscription
) {
  const prices = stripePrices(yield* ApiConfig)
  if (subscription.items.data.some((item) => prices.getPlan(item.price.id))) {
    return true
  }

  const db = yield* Db
  const [existing] = yield* db
    .select({ id: subscriptions.id })
    .from(subscriptions)
    .where(
      and(
        eq(subscriptions.stripeSubscriptionId, subscription.id),
        tamerySubscriptions
      )
    )
    .limit(1)

  return Boolean(existing)
})

const handleEvent = Effect.fn(function* handleEvent(
  event: StripeClient.Event,
  client: StripeClient
) {
  const { object } = event.data
  const subscription =
    SUBSCRIPTION_EVENTS.has(event.type) && object.object === 'subscription'
      ? object
      : null

  if (!(subscription || CREDIT_PAYMENT_EVENTS.has(event.type))) {
    return errorResponse(400, 'BAD_REQUEST', 'Stripe event not found')
  }

  return yield* Effect.gen(function* handle() {
    if (subscription && !(yield* isTamerySubscription(subscription))) {
      return
    }

    const sync: Effect.Effect<void, Error, Credits | Subscriptions> =
      subscription
        ? Effect.andThen(Subscriptions, (service) =>
            service.sync(subscription.id)
          )
        : creditPayments(event, client)

    yield* sync
  }).pipe(
    Effect.as(Response.json({ json: true })),
    Effect.catchCause((cause) => {
      const error = Cause.squash(cause)
      return Effect.logError('Stripe event failed').pipe(
        Effect.annotateLogs({
          stripeError: error instanceof Error ? error.name : typeof error,
        }),
        Effect.as(
          errorResponse(
            500,
            'INTERNAL_SERVER_ERROR',
            error instanceof Error ? error.message : 'Unknown error'
          )
        )
      )
    })
  )
})

export const stripeWebhook = Effect.fn(
  function* stripeWebhook(request: Request) {
    const verified = yield* validateRequest(request)

    if (!verified) {
      return errorResponse(401, 'UNAUTHORIZED', 'Invalid Stripe signature')
    }

    const { client, event } = verified
    return yield* handleEvent(event, client).pipe(
      Effect.tap((response) =>
        Effect.log('Stripe event').pipe(
          Effect.annotateLogs({ status: response.status })
        )
      ),
      Effect.annotateLogs({ stripeEvent: { id: event.id, type: event.type } })
    )
  },
  Effect.catchCause(() =>
    Effect.succeed(
      errorResponse(
        500,
        'INTERNAL_SERVER_ERROR',
        'An unexpected error occurred',
        false
      )
    )
  )
)
