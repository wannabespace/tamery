import { Effect } from 'effect'
import type StripeClient from 'stripe'

import { env } from '~/env'
import { Stripe } from '~/lib/stripe-service'

/** `null` when the request is not signed by Stripe; dies when webhooks are not configured. */
export const validateRequest = Effect.fn(function* validateRequest(
  request: Request
) {
  const stripe = yield* Stripe
  const webhookSecret = env.STRIPE_WEBHOOK_SECRET

  if (!stripe || !webhookSecret) {
    return yield* Effect.die(new Error('Stripe webhooks are not configured'))
  }

  const signature = request.headers.get('stripe-signature')

  if (!signature) {
    return null
  }

  return yield* Effect.promise(async (): Promise<StripeClient.Event | null> =>
    stripe.webhooks
      .constructEventAsync(await request.text(), signature, webhookSecret)
      .catch(() => null)
  )
})
