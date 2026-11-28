import { Context } from 'effect'
import type { Stripe as StripeClient } from 'stripe'

/** `null` while `STRIPE_SECRET_KEY` is unset. */
export class Stripe extends Context.Service<Stripe, StripeClient | null>()(
  'Stripe'
) {}
