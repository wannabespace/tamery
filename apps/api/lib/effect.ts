import { Context, Effect } from 'effect'

import { redis } from './redis'
import { Redis } from './redis-service'
import { stripe } from './stripe'
import { Stripe } from './stripe-service'

export const services = Context.make(Redis, redis).pipe(
  Context.add(Stripe, stripe)
)

export const runEffect = Effect.runPromiseWith(services)
