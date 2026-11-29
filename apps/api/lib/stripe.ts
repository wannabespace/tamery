import { db } from '@tamery/db'
import { users } from '@tamery/db/schema'
import type { SubscriptionPlan } from '@tamery/shared/permissions'
import { eq, sql } from 'drizzle-orm'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { Data, Effect } from 'effect'
import { Stripe } from 'stripe'

import { env } from '~/env'

export const stripe = env.STRIPE_SECRET_KEY
  ? new Stripe(env.STRIPE_SECRET_KEY, {
      apiVersion: '2026-11-18.endive',
      appInfo: {
        name: 'Tamery',
        url: env.MAIN_URL,
      },
    })
  : null

// WARN: A call under a database lock holds the lock and a pool connection as long as it runs.
export const STRIPE_UNDER_LOCK = { maxNetworkRetries: 1, timeout: 15_000 }

export const LOCK_TIMEOUT = sql`SET LOCAL lock_timeout = '5s'`

const LOCK_NOT_AVAILABLE = '55P03'

const timedOutUnderLock = (error: unknown) =>
  error instanceof Stripe.errors.StripeConnectionError ||
  (error instanceof DrizzleQueryError &&
    error.cause !== undefined &&
    'code' in error.cause &&
    error.cause.code === LOCK_NOT_AVAILABLE)

export class LockTimedOut extends Data.TaggedError('LockTimedOut')<{
  cause: unknown
}> {}

export const underLock = <A>(transaction: () => Promise<A>) =>
  Effect.tryPromise({
    catch: (cause) => new LockTimedOut({ cause }),
    try: transaction,
  }).pipe(
    Effect.catchIf(
      ({ cause }) => !timedOutUnderLock(cause),
      ({ cause }) => Effect.die(cause)
    )
  )

// WARN: Under the user row's lock, pass that `tx` and `STRIPE_UNDER_LOCK`, or the update waits on the lock.
export const getStripeCustomerId = async (
  client: Stripe,
  userId: string,
  tx: Pick<typeof db, 'select' | 'update'> = db,
  options?: Stripe.RequestOptions
) => {
  const [user] = await tx.select().from(users).where(eq(users.id, userId))
  if (!user) {
    throw new Error(`User ${userId} not found`)
  }
  if (user.stripeCustomerId) {
    return user.stripeCustomerId
  }
  const customer = await client.customers.create(
    {
      email: user.email,
      metadata: { userId: user.id },
      name: user.name,
    },
    options
  )
  await tx
    .update(users)
    .set({ stripeCustomerId: customer.id })
    .where(eq(users.id, user.id))
  return customer.id
}

const PRICE_IDS = {
  pro: {
    monthly: env.STRIPE_PRO_MONTH_PRICE_ID,
    yearly: env.STRIPE_PRO_ANNUAL_PRICE_ID,
  },
  team: {
    monthly: env.STRIPE_TEAM_MONTH_PRICE_ID,
    yearly: env.STRIPE_TEAM_ANNUAL_PRICE_ID,
  },
}

export const stripePrices = {
  getId: (plan: SubscriptionPlan, period: 'monthly' | 'yearly') =>
    PRICE_IDS[plan][period] ?? null,
  getPlan: (priceId: string): SubscriptionPlan | null =>
    (['pro', 'team'] as const).find((plan) =>
      Object.values(PRICE_IDS[plan]).includes(priceId)
    ) ?? null,
}
