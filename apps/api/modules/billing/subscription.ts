import type { SubscriptionStatus } from '@tamery/db/schema'
import { subscriptions, subscriptionSeats, users } from '@tamery/db/schema'
import { ACTIVE_SUBSCRIPTION_STATUSES } from '@tamery/shared/constants'
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'
import type { Stripe as StripeClient } from 'stripe'
import { v7 } from 'uuid'

import { ApiConfig } from '~/platform/config'
import type { Query } from '~/platform/db'
import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { STRIPE_UNDER_LOCK, underLock } from './lock'
import { stripePrices } from './prices'

// WARN: Conar's subscriptions share this table without a price id and must never grant Tamery's plan.
export const tamerySubscriptions = isNotNull(subscriptions.stripePriceId)

export const OWNER_SEATS = 1
const TRIAL_TEAM_SEATS = 2
const ENDED_STATUSES = new Set<SubscriptionStatus>([
  'canceled',
  'incomplete_expired',
])

type SeatPlan = Pick<
  typeof subscriptions.$inferSelect,
  'plan' | 'seats' | 'status'
>

const getSeatCapacity = ({ plan, seats, status }: SeatPlan) => {
  if (plan !== 'team' || !status || ENDED_STATUSES.has(status)) {
    return 0
  }

  return (
    (status === 'trialing' ? Math.min(seats, TRIAL_TEAM_SEATS) : seats) -
    OWNER_SEATS
  )
}

export const getAssignableSeats = (subscription: SeatPlan) =>
  subscription.status === 'active' || subscription.status === 'trialing'
    ? getSeatCapacity(subscription)
    : 0

const toDate = (seconds: number | null) =>
  seconds ? new Date(seconds * 1000) : null

const findSubscriptions = (query: Query, userId: string) =>
  query
    .select()
    .from(subscriptions)
    .where(
      and(
        tamerySubscriptions,
        or(
          eq(subscriptions.userId, userId),
          and(
            eq(subscriptions.plan, 'team'),
            inArray(subscriptions.status, [...ACTIVE_SUBSCRIPTION_STATUSES]),
            // WARN: ARRAY() runs the seat lookup once so both OR sides use an index; `IN (subquery)` scans every subscription.
            sql`${subscriptions.id} = ANY(ARRAY(${query
              .select({ id: subscriptionSeats.subscriptionId })
              .from(subscriptionSeats)
              .innerJoin(
                users,
                eq(users.normalizedEmail, subscriptionSeats.normalizedEmail)
              )
              // WARN: An unverified email would let anyone claim a seat meant for its owner.
              .where(
                and(eq(users.id, userId), eq(users.emailVerified, true))
              )}))`
          )
        )
      )
    )
    .orderBy(desc(eq(subscriptions.userId, userId)), desc(subscriptions.id))

const make = Effect.gen(function* makeSubscriptions() {
  const db = yield* Db
  const prices = stripePrices(yield* ApiConfig)
  const stripe = yield* Stripe

  const getAll = (userId: string) =>
    db.use((query) => findSubscriptions(query, userId))

  const get = (userId: string) =>
    getAll(userId).pipe(
      Effect.map(
        (userSubscriptions) =>
          userSubscriptions.find((s) =>
            ACTIVE_SUBSCRIPTION_STATUSES.includes(
              s.status as (typeof ACTIVE_SUBSCRIPTION_STATUSES)[number]
            )
          ) ?? null
      )
    )

  const store = Effect.fn(function* store(
    client: StripeClient,
    stripeSubscriptionId: string
  ) {
    // WARN: Held across the Stripe read, or two deliveries racing would store the older state.
    yield* db.use((query) =>
      query.execute(
        sql`SELECT pg_advisory_xact_lock(hashtext(${stripeSubscriptionId}))`
      )
    )

    const subscription = yield* Effect.promise(() =>
      client.subscriptions.retrieve(stripeSubscriptionId, {}, STRIPE_UNDER_LOCK)
    )
    const [item] = subscription.items.data

    if (!item) {
      return yield* Effect.die(
        new Error(`Subscription ${subscription.id} has no items`)
      )
    }

    const [existing] = yield* db.use((query) =>
      query
        .select({ id: subscriptions.id, plan: subscriptions.plan })
        .from(subscriptions)
        .where(eq(subscriptions.stripeSubscriptionId, subscription.id))
        .limit(1)
    )

    const plan = prices.getPlan(item.price.id) ?? existing?.plan ?? 'pro'
    const values = {
      cancelAt: toDate(subscription.cancel_at),
      cancelAtPeriodEnd: subscription.cancel_at_period_end,
      period:
        item.price.recurring?.interval === 'year'
          ? ('yearly' as const)
          : ('monthly' as const),
      periodEnd: toDate(item.current_period_end),
      periodStart: toDate(item.current_period_start),
      plan,
      price: (item.price.unit_amount ?? 0) / 100,
      seats: plan === 'team' ? (item.quantity ?? 1) : 1,
      status: subscription.status,
      stripePriceId: item.price.id,
      trialEnd: toDate(subscription.trial_end),
      trialStart: toDate(subscription.trial_start),
    }
    const id = existing?.id ?? v7()

    if (existing) {
      yield* db.use((query) =>
        query.update(subscriptions).set(values).where(eq(subscriptions.id, id))
      )
    } else {
      const { userId } = subscription.metadata

      if (!userId) {
        return yield* Effect.die(
          new Error('No userId found in subscription metadata')
        )
      }

      const [owner] = yield* db.use((query) =>
        query
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, userId))
          .for('key share')
      )

      if (!owner) {
        if (
          !ENDED_STATUSES.has(subscription.status) &&
          !subscription.cancel_at_period_end &&
          !subscription.cancel_at
        ) {
          yield* Effect.promise(() =>
            client.subscriptions.cancel(subscription.id, {}, STRIPE_UNDER_LOCK)
          )
        }

        return
      }

      yield* db.use(async (query) => {
        await query.insert(subscriptions).values({
          ...values,
          id,
          stripeSubscriptionId: subscription.id,
          userId,
        })
        await query
          .update(users)
          .set({
            stripeCustomerId:
              typeof subscription.customer === 'string'
                ? subscription.customer
                : subscription.customer.id,
          })
          .where(and(eq(users.id, userId), isNull(users.stripeCustomerId)))
      })
    }

    yield* db.use((query) =>
      query
        .delete(subscriptionSeats)
        .where(
          inArray(
            subscriptionSeats.id,
            query
              .select({ id: subscriptionSeats.id })
              .from(subscriptionSeats)
              .where(eq(subscriptionSeats.subscriptionId, id))
              .orderBy(subscriptionSeats.id)
              .offset(getSeatCapacity(values))
          )
        )
    )
  })

  const sync = Effect.fn(function* sync(stripeSubscriptionId: string) {
    if (!stripe) {
      return yield* Effect.die(new Error('Stripe is not configured'))
    }
    yield* underLock(db, store(stripe, stripeSubscriptionId)).pipe(
      Effect.catchTag('LockTimedOut', ({ cause }) =>
        Effect.die(
          new Error(
            `Timed out waiting for Stripe or another sync of ${stripeSubscriptionId}; Stripe retries the event`,
            { cause }
          )
        )
      )
    )
  })

  return { get, getAll, sync }
})

export class Subscriptions extends Context.Service<
  Subscriptions,
  Effect.Success<typeof make>
>()('billing/Subscriptions') {
  static readonly layer = Layer.effect(this, make)
}

export type Subscription = Effect.Success<
  ReturnType<Subscriptions['Service']['get']>
>
