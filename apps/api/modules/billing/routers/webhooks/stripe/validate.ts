import { Effect, Redacted } from 'effect'
import type StripeClient from 'stripe'

import { ApiConfig } from '~/platform/config'
import { Stripe } from '~/platform/stripe'

export const validateRequest = Effect.fn(function* validateRequest(
  request: Request
) {
  const stripe = yield* Stripe
  const { STRIPE_WEBHOOK_SECRET: webhookSecret } = yield* ApiConfig

  if (!stripe || !webhookSecret) {
    return yield* Effect.die(new Error('Stripe webhooks are not configured'))
  }

  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return null
  }

  const event = yield* Effect.promise(
    async (): Promise<StripeClient.Event | null> =>
      stripe.webhooks
        .constructEventAsync(
          await request.text(),
          signature,
          Redacted.value(webhookSecret)
        )
        .catch(() => null)
  )
  return event && { client: stripe, event }
})
