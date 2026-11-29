import { Context } from 'effect'
import type { Stripe as StripeClient } from 'stripe'

export class Stripe extends Context.Service<Stripe, StripeClient | null>()(
  'platform/Stripe'
) {}
