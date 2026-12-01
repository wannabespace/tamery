import { users } from '@tamery/db/schema'
import { eq, sql } from 'drizzle-orm'
import { Effect } from 'effect'
import type { Stripe as StripeClient } from 'stripe'

import type { Db } from '~/platform/db'

export const getStripeCustomerId = Effect.fn(function* getStripeCustomerId(
  db: Db['Service'],
  client: StripeClient,
  userId: string
) {
  const [user] = yield* db.select().from(users).where(eq(users.id, userId))
  if (!user) {
    return yield* Effect.die(new Error(`User ${userId} not found`))
  }
  if (user.stripeCustomerId) {
    return user.stripeCustomerId
  }
  // WARN: The idempotency key gives concurrent and retried first calls one customer for 24 hours, and the first stored id wins.
  const customer = yield* Effect.promise(() =>
    client.customers.create(
      { email: user.email, metadata: { userId: user.id }, name: user.name },
      { idempotencyKey: `customer:${user.id}` }
    )
  )
  const [stored] = yield* db
    .update(users)
    .set({
      stripeCustomerId: sql`coalesce(${users.stripeCustomerId}, ${customer.id})`,
    })
    .where(eq(users.id, user.id))
    .returning({ stripeCustomerId: users.stripeCustomerId })
  return stored?.stripeCustomerId ?? customer.id
})
