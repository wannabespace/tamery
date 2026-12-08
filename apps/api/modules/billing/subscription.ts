import type { SubscriptionStatus } from '@tamery/db/schema'
import { subscriptions, subscriptionSeats, users } from '@tamery/db/schema'
import { PRO_TRIAL_DAYS } from '@tamery/shared/billing/credits'
import { ACTIVE_SUBSCRIPTION_STATUSES } from '@tamery/shared/constants'
import {
  CheckoutTimedOut,
  StripeNotConfigured,
} from '@tamery/shared/errors/billing'
import {
  BadRequest,
  Conflict,
  InternalError,
  NotFound,
  TooManyRequests,
} from '@tamery/shared/errors/http'
import { pick } from '@tamery/shared/utils'
import { and, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { RateLimiter } from 'effect/persistence'
import type { Stripe as StripeClient } from 'stripe'
import normalizeEmail from 'validator/lib/normalizeEmail.js'

import { ApiConfig } from '~/platform/config'
import { Db } from '~/platform/db'
import { Emails } from '~/platform/emails'
import { Stripe } from '~/platform/stripe'

import { getStripeCustomerId } from './customer'
import { STRIPE_UNDER_LOCK, underLock } from './lock'
import { stripePrices } from './prices'

// WARN(security): Conar's subscriptions share this table without a price id and must never grant Tamery's plan.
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

const DEFAULT_TEAM_SEATS = 2

const noTeam = () =>
  new NotFound({ message: 'You need a Team plan to assign seats.' })

const make = Effect.gen(function* makeSubscriptions() {
  const db = yield* Db
  const config = yield* ApiConfig
  const prices = stripePrices(config)
  const stripe = yield* Stripe
  const emails = yield* Emails
  const limiter = yield* RateLimiter.RateLimiter

  const getAll = (userId: string) =>
    db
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
              // WARN(engine): ARRAY() runs the seat lookup once so both OR sides use an index; `IN (subquery)` scans every subscription.
              sql`${subscriptions.id} = ANY(ARRAY(${db
                .select({ id: subscriptionSeats.subscriptionId })
                .from(subscriptionSeats)
                .innerJoin(
                  users,
                  eq(users.normalizedEmail, subscriptionSeats.normalizedEmail)
                )
                .where(
                  and(eq(users.id, userId), eq(users.emailVerified, true))
                )}))`
            )
          )
        )
      )
      .orderBy(desc(eq(subscriptions.userId, userId)), desc(subscriptions.id))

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
    // WARN(race): Held across the Stripe read, or two deliveries racing would store the older state.
    yield* db.execute(
      sql`SELECT pg_advisory_xact_lock(hashtext(${stripeSubscriptionId}))`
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

    const [existing] = yield* db
      .select({ id: subscriptions.id, plan: subscriptions.plan })
      .from(subscriptions)
      .where(eq(subscriptions.stripeSubscriptionId, subscription.id))
      .limit(1)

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
    const id = existing?.id ?? SecureRandom.uuidV7Unsafe()

    if (existing) {
      yield* db
        .update(subscriptions)
        .set(values)
        .where(eq(subscriptions.id, id))
    } else {
      const { userId } = subscription.metadata

      if (!userId) {
        return yield* Effect.die(
          new Error('No userId found in subscription metadata')
        )
      }

      const [owner] = yield* db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .for('key share')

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

      yield* db.insert(subscriptions).values({
        ...values,
        id,
        stripeSubscriptionId: subscription.id,
        userId,
      })
      yield* db
        .update(users)
        .set({
          stripeCustomerId:
            typeof subscription.customer === 'string'
              ? subscription.customer
              : subscription.customer.id,
        })
        .where(and(eq(users.id, userId), isNull(users.stripeCustomerId)))
    }

    yield* db
      .delete(subscriptionSeats)
      .where(
        inArray(
          subscriptionSeats.id,
          db
            .select({ id: subscriptionSeats.id })
            .from(subscriptionSeats)
            .where(eq(subscriptionSeats.subscriptionId, id))
            .orderBy(subscriptionSeats.id)
            .offset(getSeatCapacity(values))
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

  const getOwnTeam = (userId: string) =>
    get(userId).pipe(
      Effect.map((subscription) =>
        subscription?.userId === userId && subscription.plan === 'team'
          ? subscription
          : null
      )
    )

  const list = (userId: string) =>
    getAll(userId).pipe(
      Effect.map((rows) =>
        rows.map((subscription) =>
          subscription.userId === userId
            ? {
                ...pick(subscription, [
                  'cancelAt',
                  'cancelAtPeriodEnd',
                  'id',
                  'period',
                  'periodEnd',
                  'periodStart',
                  'plan',
                  'price',
                  'seats',
                  'status',
                  'trialEnd',
                  'trialStart',
                ]),
                assignableSeats: getAssignableSeats(subscription),
                isOwner: true as const,
              }
            : {
                ...pick(subscription, ['plan', 'status']),
                isOwner: false as const,
              }
        )
      )
    )

  const addSeat = Effect.fn(function* addSeat(
    owner: { email: string; id: string },
    email: string
  ) {
    const normalizedEmail = normalizeEmail(email) || email

    if (normalizedEmail === (normalizeEmail(owner.email) || owner.email)) {
      return yield* new BadRequest({
        message: 'You already have a seat on your own plan.',
      })
    }

    const team = yield* getOwnTeam(owner.id)

    if (!team) {
      return yield* noTeam()
    }

    const inserted = yield* db.transaction(() =>
      Effect.gen(function* assignSeat() {
        const [locked] = yield* db
          .select({
            plan: subscriptions.plan,
            seats: subscriptions.seats,
            status: subscriptions.status,
          })
          .from(subscriptions)
          .where(eq(subscriptions.id, team.id))
          .for('update')

        const assigned = yield* db
          .select({ normalizedEmail: subscriptionSeats.normalizedEmail })
          .from(subscriptionSeats)
          .where(eq(subscriptionSeats.subscriptionId, team.id))

        if (assigned.some((seat) => seat.normalizedEmail === normalizedEmail)) {
          return false
        }

        if (!locked) {
          return yield* noTeam()
        }

        if (locked.status === 'past_due' && locked.plan === 'team') {
          return yield* new Conflict({
            message: 'Update your payment method before assigning more seats.',
          })
        }

        const assignable = getAssignableSeats(locked)

        if (assigned.length >= assignable) {
          return yield* new Conflict({
            message:
              locked.status === 'trialing' &&
              assignable < locked.seats - OWNER_SEATS
                ? 'During the trial you can give one seat. Add more once your plan is paid.'
                : 'Every seat is taken. Add seats or remove someone first.',
          })
        }

        const allowed = yield* Effect.all(
          [
            { key: `team-seat-email:owner:${owner.id}`, limit: 20 },
            { key: `team-seat-email:recipient:${normalizedEmail}`, limit: 3 },
          ].map((seatEmails) =>
            limiter.consume({ ...seatEmails, window: '1 day' }).pipe(
              Effect.as(true),
              Effect.catchReason(
                'RateLimiterError',
                'RateLimitExceeded',
                () => Effect.succeed(false),
                (reason) => Effect.die(reason)
              )
            )
          ),
          { concurrency: 'unbounded' }
        )

        if (allowed.includes(false)) {
          return yield* new TooManyRequests({
            message: 'Too many seat emails today. Try again tomorrow.',
          })
        }

        yield* db
          .insert(subscriptionSeats)
          .values({ email, normalizedEmail, subscriptionId: team.id })

        return true
      })
    )

    if (!inserted) {
      return { alreadyAssigned: true, emailed: false }
    }

    const emailed = yield* emails.send({
      props: {
        ownerEmail: owner.email,
        url: `${config.MAIN_URL}/account/plan`,
      },
      subject: 'You have a seat on a Tamery Team plan',
      template: 'TeamSeat',
      to: email,
    })

    return { alreadyAssigned: false, emailed }
  })

  const seats = {
    add: addSeat,
    list: (userId: string) =>
      getOwnTeam(userId).pipe(
        Effect.andThen((team) =>
          team
            ? db
                .select({
                  email: subscriptionSeats.email,
                  id: subscriptionSeats.id,
                })
                .from(subscriptionSeats)
                .where(eq(subscriptionSeats.subscriptionId, team.id))
                .orderBy(subscriptionSeats.id)
            : Effect.succeed([])
        )
      ),
    remove: (userId: string, id: string) =>
      getOwnTeam(userId).pipe(
        Effect.andThen((team) =>
          team
            ? Effect.asVoid(
                db
                  .delete(subscriptionSeats)
                  .where(
                    and(
                      eq(subscriptionSeats.id, id),
                      eq(subscriptionSeats.subscriptionId, team.id)
                    )
                  )
              )
            : Effect.void
        )
      ),
  }

  const checkout = Effect.fn(function* checkout(
    userId: string,
    {
      cancelUrl,
      isYearly,
      plan,
      successUrl,
    }: {
      cancelUrl: string
      isYearly: boolean
      plan: 'pro' | 'team'
      successUrl: string
    }
  ) {
    if (!stripe) {
      return yield* new StripeNotConfigured()
    }

    const priceId = prices.getId(plan, isYearly ? 'yearly' : 'monthly')

    if (!priceId) {
      return yield* new InternalError({
        message: 'Stripe price is not configured',
      })
    }

    const customerId = yield* getStripeCustomerId(db, stripe, userId)

    // WARN(race): The row lock serializes a user's checkouts, so two tabs cannot pay for two plans.
    return yield* underLock(
      db,
      Effect.gen(function* lockedCheckout() {
        yield* db
          .select({ id: users.id })
          .from(users)
          .where(eq(users.id, userId))
          .for('update')

        const subscription = yield* get(userId)

        if (subscription?.userId === userId) {
          return yield* new Conflict({
            message:
              'You already have a plan. Change it in the billing portal.',
          })
        }

        const [previous] = yield* db
          .select({ id: subscriptions.id })
          .from(subscriptions)
          .where(and(eq(subscriptions.userId, userId), tamerySubscriptions))
          .limit(1)

        const session = yield* Effect.promise(async () => {
          const open = await stripe.checkout.sessions.list(
            { customer: customerId, status: 'open' },
            STRIPE_UNDER_LOCK
          )

          // WARN(contract): Expires subscription checkouts only: the same customer's open AI credits checkout must survive.
          await Promise.all(
            open.data
              .filter(({ mode }) => mode === 'subscription')
              .map(({ id }) =>
                stripe.checkout.sessions.expire(id, {}, STRIPE_UNDER_LOCK)
              )
          )

          return stripe.checkout.sessions.create(
            {
              cancel_url: cancelUrl,
              customer: customerId,
              line_items: [
                {
                  price: priceId,
                  ...(plan === 'team'
                    ? {
                        adjustable_quantity: { enabled: true, minimum: 1 },
                        quantity: DEFAULT_TEAM_SEATS,
                      }
                    : { quantity: 1 }),
                },
              ],
              metadata: { userId },
              mode: 'subscription',
              subscription_data: {
                metadata: { userId },
                ...(!previous && { trial_period_days: PRO_TRIAL_DAYS }),
              },
              success_url: successUrl,
            },
            STRIPE_UNDER_LOCK
          )
        })

        if (!session.url) {
          return yield* new InternalError({
            message: 'Failed to create checkout session',
          })
        }

        return { url: session.url }
      })
    ).pipe(Effect.catchTag('LockTimedOut', () => new CheckoutTimedOut()))
  })

  return { checkout, get, getAll, list, seats, sync }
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
