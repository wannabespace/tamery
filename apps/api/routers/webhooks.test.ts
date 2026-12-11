import { expect, mock, test } from 'bun:test'
import { createHmac } from 'node:crypto'

import { Effect, Layer, ManagedRuntime, Redacted } from 'effect'
import { FetchHttpClient } from 'effect/http'
import { Redis } from 'effect/persistence'
import { Stripe } from 'stripe'

import { Credits, Subscriptions } from '~/modules/billing'
import { Releases } from '~/modules/release-announcement'
import { BackgroundWork } from '~/platform/background'
import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'
import { GitHub } from '~/platform/github'
import { Stripe as StripeService } from '~/platform/stripe'

const STRIPE_SECRET = 'whsec_test'
const TODESKTOP_SECRET = 'todesktop_test'

const runtime = ManagedRuntime.make(
  Releases.layer.pipe(
    Layer.provideMerge(
      Layer.mergeAll(
        BackgroundWork.layer,
        FetchHttpClient.layer,
        Layer.succeed(Redis.Redis, {
          send: () => Effect.die('unused'),
        } as never),
        Layer.succeed(ApiConfig, {
          ALERTS_EMAIL: 'alerts@tamery.test',
          GITHUB_TOKEN: Redacted.make('test'),
          STRIPE_PRO_ANNUAL_PRICE_ID: 'price_pro_annual',
          STRIPE_PRO_MONTH_PRICE_ID: 'price_pro_month',
          STRIPE_TEAM_ANNUAL_PRICE_ID: 'price_team_annual',
          STRIPE_TEAM_MONTH_PRICE_ID: 'price_team_month',
          STRIPE_WEBHOOK_SECRET: Redacted.make(STRIPE_SECRET),
          TODESKTOP_WEBHOOK_SECRET: Redacted.make(TODESKTOP_SECRET),
        } as never),
        Layer.succeed(Credits, {} as never),
        Layer.succeed(Db, {
          select: () => ({
            from: () => ({
              where: () => ({ limit: () => Effect.succeed([]) }),
            }),
          }),
        } as never),
        Layer.succeed(Emails, { send: () => Effect.succeed(true) } as never),
        Layer.succeed(GitHub, {
          rest: {
            repos: {
              createRelease: () =>
                Promise.resolve({
                  data: { body: null, html_url: '', id: 1, tag_name: 'v1.2.3' },
                }),
              updateRelease: mock(),
            },
          },
        } as never),
        Layer.succeed(StripeService, new Stripe('sk_test')),
        Layer.succeed(Subscriptions, {} as never)
      )
    )
  )
)

mock.module('~/runtime', () => ({ runtime }))
const { webhooksRouter } = await import('./webhooks')

// WARN(contract): Not `JSON.stringify` output: a signature covers the exact bytes sent, so a handler that re-serializes the body would refuse this.
const stripeEvent = `{ "id": "evt_test", "object": "event",
  "type": "customer.subscription.updated",
  "data": { "object": { "object": "subscription", "id": "sub_test",
    "items": { "data": [ { "price": { "id": "price_other_product" } } ] } } } }`

const stripeSignature = (secret: string) =>
  new Stripe('sk_test').webhooks.generateTestHeaderStringAsync({
    payload: stripeEvent,
    secret,
  })

const postStripe = (signature: string | null) =>
  webhooksRouter.request('/stripe', {
    body: stripeEvent,
    headers: signature ? { 'stripe-signature': signature } : {},
    method: 'POST',
  })

test('Stripe: the route verifies the raw body as sent', async () => {
  const response = await postStripe(await stripeSignature(STRIPE_SECRET))
  expect(response.status).toBe(200)
})

test.each([
  ['forged', () => stripeSignature('whsec_other')],
  ['missing', () => Promise.resolve(null)],
])('Stripe: a %s signature is refused with its reason', async (_, sign) => {
  const response = await postStripe(await sign())
  expect(response.status).toBe(401)
  expect(await response.text()).toBe('Invalid Stripe signature')
})

const todesktopBuild = `{ "buildId": "build",  "appVersion": "1.2.3" }`

const postTodesktop = (signature: string | null) =>
  webhooksRouter.request('/todesktop', {
    body: todesktopBuild,
    headers: signature ? { 'X-ToDesktop-HMAC-SHA256': signature } : {},
    method: 'POST',
  })

test('ToDesktop: the route verifies the raw body as sent', async () => {
  const response = await postTodesktop(
    createHmac('sha256', TODESKTOP_SECRET).update(todesktopBuild).digest('hex')
  )
  expect(response.status).toBe(200)
})

test.each([
  [
    'forged',
    createHmac('sha256', 'other').update(todesktopBuild).digest('hex'),
    'Invalid webhook signature',
  ],
  [
    'canonical-JSON',
    createHmac('sha256', TODESKTOP_SECRET)
      .update(JSON.stringify(JSON.parse(todesktopBuild)))
      .digest('hex'),
    'Invalid webhook signature',
  ],
  ['missing', null, 'Missing X-ToDesktop-HMAC-SHA256 header'],
])(
  'ToDesktop: a %s signature is refused with its reason',
  async (_, signature, reason) => {
    const response = await postTodesktop(signature)
    expect(response.status).toBe(401)
    expect(await response.text()).toBe(reason)
  }
)
