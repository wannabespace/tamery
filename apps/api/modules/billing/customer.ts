import { users } from '@tamery/db/schema'
import { eq } from 'drizzle-orm'
import { Effect } from 'effect'
import type { Stripe as StripeClient } from 'stripe'

import type { Db } from '~/platform/db'

import { STRIPE_UNDER_LOCK, underLock } from './lock'

// WARN: Uninterruptible: a disconnect after the customer is created would orphan it, and the next call would create another.
export const getStripeCustomerId = Effect.fn(function* getStripeCustomerId(
  db: Db['Service'],
  client: StripeClient,
  userId: string
) {
  const [known] = yield* db
    .select({ stripeCustomerId: users.stripeCustomerId })
    .from(users)
    .where(eq(users.id, userId))
  if (known?.stripeCustomerId) {
    return known.stripeCustomerId
  }
  // WARN: The row lock makes concurrent first checkouts share one customer.
  return yield* underLock(
    db,
    Effect.gen(function* createCustomer() {
      const [user] = yield* db
        .select()
        .from(users)
        .where(eq(users.id, userId))
        .for('update')
      if (!user) {
        return yield* Effect.die(new Error(`User ${userId} not found`))
      }
      if (user.stripeCustomerId) {
        return user.stripeCustomerId
      }
      const customer = yield* Effect.promise(() =>
        client.customers.create(
          { email: user.email, metadata: { userId: user.id }, name: user.name },
          STRIPE_UNDER_LOCK
        )
      )
      yield* db
        .update(users)
        .set({ stripeCustomerId: customer.id })
        .where(eq(users.id, user.id))
      return customer.id
    })
  )
}, Effect.uninterruptible)
