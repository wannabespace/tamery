import { Context, Effect, Layer, Redacted } from 'effect'
import { Stripe as StripeClient } from 'stripe'

import { ApiConfig } from './config'

export class Stripe extends Context.Service<Stripe, StripeClient | null>()(
  'platform/Stripe'
) {
  static readonly layer = Layer.effect(
    this,
    ApiConfig.pipe(
      Effect.map((config) =>
        config.STRIPE_SECRET_KEY
          ? new StripeClient(Redacted.value(config.STRIPE_SECRET_KEY), {
              apiVersion: '2026-11-18.endive',
              appInfo: { name: 'Tamery', url: config.MAIN_URL },
            })
          : null
      )
    )
  )
}
