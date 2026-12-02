import { expect, test } from 'bun:test'

import { Effect, Layer, ManagedRuntime, Redacted } from 'effect'
import { Stripe } from 'stripe'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Stripe as StripeService } from '~/platform/stripe'

import { stripeWebhook } from '.'
import { Credits } from '../../../credits'
import { Subscriptions } from '../../../subscription'

const STRIPE_WEBHOOK_SECRET = 'whsec_test'

const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    Layer.succeed(ApiConfig, {
      STRIPE_PRO_ANNUAL_PRICE_ID: 'price_pro_annual',
      STRIPE_PRO_MONTH_PRICE_ID: 'price_pro_month',
      STRIPE_TEAM_ANNUAL_PRICE_ID: 'price_team_annual',
      STRIPE_TEAM_MONTH_PRICE_ID: 'price_team_month',
      STRIPE_WEBHOOK_SECRET: Redacted.make(STRIPE_WEBHOOK_SECRET),
    } as never),
    Layer.succeed(Credits, {} as never),
    Layer.succeed(Db, {
      select: () => ({
        from: () => ({
          where: () => ({ limit: () => Effect.succeed([]) }),
        }),
      }),
    } as never),
    Layer.succeed(StripeService, new Stripe('sk_test')),
    Layer.succeed(Subscriptions, {} as never)
  )
)

const stripeEvent = JSON.stringify({
  data: {
    object: {
      id: 'sub_test',
      items: { data: [{ price: { id: 'price_other_product' } }] },
      object: 'subscription',
    },
  },
  id: 'evt_test',
  object: 'event',
  type: 'customer.subscription.updated',
})

const postStripe = async (secret: string) =>
  runtime.runPromise(
    stripeWebhook(
      new Request('https://api.tamery.test/rpc/webhooks/stripe', {
        body: stripeEvent,
        headers: {
          'content-type': 'application/json',
          'stripe-signature': await new Stripe(
            'sk_test'
          ).webhooks.generateTestHeaderStringAsync({
            payload: stripeEvent,
            secret,
          }),
        },
        method: 'POST',
      })
    )
  )

test('Stripe: a signed event reaches its handler', async () => {
  const response = await postStripe(STRIPE_WEBHOOK_SECRET)

  expect(response.status).toBe(200)
})

test('Stripe: an event signed with another secret is refused', async () => {
  const response = await postStripe('whsec_other')

  expect(response.status).toBe(401)
})
