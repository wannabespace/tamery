import { users } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'
import type { Stripe as StripeClient } from 'stripe'

import type { Db } from '~/platform/db'

// WARN: Uninterruptible: a disconnect after the customer is created would orphan it, and the next call would create another.
export const getStripeCustomerId = Effect.fn(function* getStripeCustomerId(
  db: Db['Service'],
  client: StripeClient,
  userId: string,
  options?: StripeClient.RequestOptions
) {
  const [user] = yield* db.use((query) =>
    query.select().from(users).where(eq(users.id, userId))
  )
  if (!user) {
    return yield* Effect.die(new Error(`User ${userId} not found`))
  }
  if (user.stripeCustomerId) {
    return user.stripeCustomerId
  }
  const customer = yield* Effect.promise(() =>
    client.customers.create(
      { email: user.email, metadata: { userId: user.id }, name: user.name },
      options
    )
  )
  yield* db.use((query) =>
    query
      .update(users)
      .set({ stripeCustomerId: customer.id })
      .where(eq(users.id, user.id))
  )
  return customer.id
}, Effect.uninterruptible)
