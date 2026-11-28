import { Context, Effect } from 'effect'

import { redis } from './redis'
import { Redis } from './redis-service'
import { stripe } from './stripe'
import { Stripe } from './stripe-service'

export const services = Context.make(Redis, redis).pipe(
  Context.add(Stripe, stripe)
)

/** Runs an effect outside an oRPC `.effect` handler; a failure rejects with the error the effect failed or died with. */
export const runEffect = Effect.runPromiseWith(services)
