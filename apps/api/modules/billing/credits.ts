import { NodeRedis } from '@effect/platform-node'
import { AiFeature } from '@tamery/ai/usage'
import {
  aiUsage as aiUsageTable,
  creditAccounts,
  creditTopUps,
  users,
} from '@tamery/db/schema'
import {
  CREDIT_TOP_UP,
  PRO_INCLUDED_AI_USD,
  topUpChargeCents,
} from '@tamery/shared/credits'
import { PaidCallsBusy } from '@tamery/shared/errors/billing'
import { addMonths, differenceInMonths } from 'date-fns'
import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  ne,
  sql,
  sum,
} from 'drizzle-orm'
import { Cause, Context, Effect, Exit, Layer } from 'effect'
import { Stripe as StripeClient } from 'stripe'
import { v7 } from 'uuid'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { getStripeCustomerId } from './customer'
import { STRIPE_UNDER_LOCK } from './lock'
import type { Subscription } from './subscription'
import { Subscriptions } from './subscription'

const STALE_ATTEMPT_MS = 24 * 60 * 60 * 1000

const PAID_CALLS_AT_ONCE = 4
const PAID_CALL_MS = 15 * 60 * 1000

const paidCallsKey = (userId: string) => `credits:paid-calls:${userId}`

export const CREDITS_PAYMENT_KIND = 'ai_credits'

const periodStart = (subscription: Subscription) => {
  const start = subscription?.periodStart ?? new Date(0)
  return addMonths(start, differenceInMonths(new Date(), start))
}

const getUuidV7Time = (id: string) =>
  Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16)

const make = Effect.gen(function* makeCredits() {
  const db = yield* Db
  const { client: redis } = yield* NodeRedis.NodeRedis
  const stripe = yield* Stripe
  const subscriptions = yield* Subscriptions

  const getIncludedSpent = (userId: string, since: Date) =>
    db
      .select({ cost: sum(aiUsageTable.cost).mapWith(Number) })
      .from(aiUsageTable)
      .where(
        and(
          eq(aiUsageTable.userId, userId),
          eq(aiUsageTable.ownKey, false),
          ne(aiUsageTable.feature, AiFeature.DiagnoseConnection),
          gt(aiUsageTable.createdAt, since)
        )
      )
      .pipe(Effect.map(([spent]) => spent?.cost ?? 0))

  const getAccount = (userId: string) =>
    db
      .select()
      .from(creditAccounts)
      .where(eq(creditAccounts.userId, userId))
      .pipe(Effect.map(([account]) => account ?? null))

  const failAutoTopUp = (userId: string, attemptId: string, declined = true) =>
    db
      .update(creditAccounts)
      .set({
        autoTopUpAttemptId: null,
        ...(declined && {
          autoTopUpEnabled: false,
          autoTopUpFailedAt: new Date(),
        }),
      })
      .where(
        and(
          eq(creditAccounts.userId, userId),
          eq(creditAccounts.autoTopUpAttemptId, attemptId)
        )
      )

  // WARN(race): Uninterruptible: a disconnect between claiming the attempt and charging or releasing it would block every later auto top-up.
  const topUpAutomatically = Effect.fn(function* topUpAutomatically(
    userId: string
  ) {
    if (!stripe) {
      return false
    }
    const attemptId = v7()
    const [account] = yield* db
      .update(creditAccounts)
      .set({ autoTopUpAttemptId: attemptId })
      .where(
        and(
          eq(creditAccounts.userId, userId),
          eq(creditAccounts.autoTopUpEnabled, true),
          isNull(creditAccounts.autoTopUpAttemptId),
          isNotNull(creditAccounts.autoTopUpPaymentMethodId),
          lt(creditAccounts.balance, creditAccounts.autoTopUpThreshold)
        )
      )
      .returning()
    const paymentMethod = account?.autoTopUpPaymentMethodId
    if (!(account && paymentMethod)) {
      return false
    }
    const exit = yield* getStripeCustomerId(db, stripe, userId).pipe(
      Effect.flatMap((customer) =>
        Effect.promise(() =>
          stripe.paymentIntents.create(
            {
              amount: topUpChargeCents(account.autoTopUpAmount),
              automatic_payment_methods: {
                allow_redirects: 'never',
                enabled: true,
              },
              confirm: true,
              currency: 'usd',
              customer,
              description: `Tamery AI credits (auto top-up), including a ${CREDIT_TOP_UP.fee * 100}% fee`,
              metadata: {
                amount: String(account.autoTopUpAmount),
                attemptId,
                kind: CREDITS_PAYMENT_KIND,
                userId,
              },
              off_session: true,
              payment_method: paymentMethod,
            },
            { ...STRIPE_UNDER_LOCK, idempotencyKey: attemptId }
          )
        )
      ),
      Effect.exit
    )
    if (
      Exit.isSuccess(exit) &&
      ['processing', 'succeeded'].includes(exit.value.status)
    ) {
      return true
    }
    const error = Exit.isFailure(exit) ? Cause.squash(exit.cause) : null
    if (error) {
      yield* Effect.logError(
        `auto top-up for ${userId} failed`,
        error instanceof StripeClient.errors.StripeError
          ? { code: error.code, type: error.type }
          : { type: error instanceof Error ? error.name : typeof error }
      )
    }
    yield* failAutoTopUp(
      userId,
      attemptId,
      !error || error instanceof StripeClient.errors.StripeCardError
    )
    return false
  }, Effect.uninterruptible)

  const hold = Effect.fn(function* hold(userId: string, callId: string) {
    const key = paidCallsKey(userId)
    const now = Date.now()
    const replies = yield* Effect.promise(() =>
      redis
        .multi()
        .zRemRangeByScore(key, '-inf', now)
        .zAdd(key, { score: now + PAID_CALL_MS, value: callId })
        .zCard(key)
        .pExpire(key, PAID_CALL_MS)
        .exec()
    )
    if (Number(replies[2]) <= PAID_CALLS_AT_ONCE) {
      return true
    }
    yield* Effect.promise(() => redis.zRem(key, callId))
    return false
  })

  const release = (userId: string, callId: string) =>
    Effect.promise(() => redis.zRem(paidCallsKey(userId), callId))

  return {
    /** WARN(contract): The one answer to whether Tamery credits can pay now: the list, the chat's models, the window's agent choice and every payer read it. */
    canUseAi: Effect.fn(function* canUseAi(
      userId: string,
      subscription: Subscription
    ) {
      if (!subscription) {
        return false
      }
      const [spent, account] = yield* Effect.all(
        [
          getIncludedSpent(userId, periodStart(subscription)),
          getAccount(userId),
        ],
        { concurrency: 'unbounded' }
      )
      return (
        (account?.balance ?? 0) + Math.max(0, PRO_INCLUDED_AI_USD - spent) > 0
      )
    }),
    credit: (topUp: {
      amount: number
      attemptId: string | null
      paymentIntentId: string
      paymentMethodId: string | null
      userId: string
    }) =>
      db.transaction(() =>
        Effect.gen(function* credit() {
          const [owner] = yield* db
            .select({ id: users.id })
            .from(users)
            .where(eq(users.id, topUp.userId))
            .for('key share')
          if (!owner) {
            return false
          }
          const [inserted] = yield* db
            .insert(creditTopUps)
            .values({
              amount: topUp.amount,
              automatic: !!topUp.attemptId,
              stripePaymentIntentId: topUp.paymentIntentId,
              userId: topUp.userId,
            })
            .onConflictDoNothing()
            .returning({ id: creditTopUps.id })
          if (!inserted) {
            return true
          }
          yield* db
            .insert(creditAccounts)
            .values({
              autoTopUpPaymentMethodId: topUp.paymentMethodId,
              balance: topUp.amount,
              userId: topUp.userId,
            })
            .onConflictDoUpdate({
              set: {
                balance: sql`${creditAccounts.balance} + ${topUp.amount}`,
                ...(topUp.attemptId
                  ? {
                      autoTopUpAttemptId: sql`nullif(${creditAccounts.autoTopUpAttemptId}, ${topUp.attemptId}::uuid)`,
                      autoTopUpFailedAt: null,
                    }
                  : { autoTopUpPaymentMethodId: topUp.paymentMethodId }),
              },
              target: creditAccounts.userId,
            })
          return true
        })
      ),
    failAutoTopUp,
    get: Effect.fn(function* get(userId: string) {
      const since = periodStart(yield* subscriptions.get(userId))
      const [spent, account, topUps] = yield* Effect.all(
        [
          getIncludedSpent(userId, since),
          getAccount(userId),
          db
            .select({
              amount: creditTopUps.amount,
              automatic: creditTopUps.automatic,
              createdAt: creditTopUps.createdAt,
              id: creditTopUps.id,
            })
            .from(creditTopUps)
            .where(eq(creditTopUps.userId, userId))
            .orderBy(desc(creditTopUps.createdAt))
            .limit(20),
        ],
        { concurrency: 'unbounded' }
      )
      return {
        autoTopUp: {
          amount: account?.autoTopUpAmount ?? null,
          enabled: account?.autoTopUpEnabled ?? false,
          failedAt: account?.autoTopUpFailedAt ?? null,
          threshold: account?.autoTopUpThreshold ?? null,
        },
        balance: account?.balance ?? 0,
        included: {
          budget: PRO_INCLUDED_AI_USD,
          since,
          spent: Math.min(spent, PRO_INCLUDED_AI_USD),
        },
        topUps,
      }
    }),
    hasUser: (userId: string) =>
      db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.id, userId))
        .pipe(Effect.map(([user]) => !!user)),
    hold,
    inPaidSlot: <A, E, R>(userId: string, run: Effect.Effect<A, E, R>) =>
      Effect.acquireUseRelease(
        Effect.gen(function* takeSlot() {
          const callId = v7()
          if (!(yield* hold(userId, callId))) {
            return yield* Effect.fail(new PaidCallsBusy())
          }
          return callId
        }),
        () => run,
        (callId) => release(userId, callId)
      ),
    release,
    reverse: (paymentIntentId: string, share: number, won = false) =>
      db.transaction(() =>
        Effect.gen(function* reverse() {
          const [topUp] = yield* db
            .select()
            .from(creditTopUps)
            .where(eq(creditTopUps.stripePaymentIntentId, paymentIntentId))
            .for('update')
          if (!topUp) {
            return false
          }
          const target = topUp.amount * Math.min(share, 1)
          const reversed = won ? target : Math.max(target, topUp.reversed)
          const taken = reversed - topUp.reversed
          if (taken === 0) {
            return true
          }
          yield* db
            .update(creditTopUps)
            .set({ reversed })
            .where(eq(creditTopUps.id, topUp.id))
          yield* db
            .update(creditAccounts)
            .set({ balance: sql`${creditAccounts.balance} - ${taken}` })
            .where(eq(creditAccounts.userId, topUp.userId))
          return true
        })
      ),
    setAutoTopUp: Effect.fn(function* setAutoTopUp(
      userId: string,
      settings: { amount: number; enabled: boolean; threshold: number }
    ) {
      const account = yield* getAccount(userId)
      if (settings.enabled && !account?.autoTopUpPaymentMethodId) {
        return null
      }
      const attemptId = account?.autoTopUpAttemptId
      const values = {
        autoTopUpAmount: settings.amount,
        autoTopUpEnabled: settings.enabled,
        autoTopUpFailedAt: null,
        autoTopUpThreshold: settings.threshold,
      }
      yield* db
        .insert(creditAccounts)
        .values({ ...values, userId })
        .onConflictDoUpdate({
          set: {
            ...values,
            ...(settings.enabled &&
              attemptId &&
              Date.now() - getUuidV7Time(attemptId) > STALE_ATTEMPT_MS && {
                autoTopUpAttemptId: sql`nullif(${creditAccounts.autoTopUpAttemptId}, ${attemptId}::uuid)`,
              }),
          },
          target: creditAccounts.userId,
        })
      return {
        charging: settings.enabled && (yield* topUpAutomatically(userId)),
      }
    }),
    settle: Effect.fn(function* settle(
      usage: typeof aiUsageTable.$inferInsert
    ) {
      const { cost, userId } = usage
      const subscription =
        cost && !usage.ownKey && usage.feature !== AiFeature.DiagnoseConnection
          ? yield* subscriptions.get(userId)
          : null
      if (!(cost && subscription)) {
        yield* db.insert(aiUsageTable).values(usage)
        return
      }
      const debited = yield* db.transaction(() =>
        Effect.gen(function* debit() {
          yield* db
            .insert(creditAccounts)
            .values({ userId })
            .onConflictDoNothing()
          yield* db
            .select({ id: creditAccounts.id })
            .from(creditAccounts)
            .where(eq(creditAccounts.userId, userId))
            .for('update')
          const before = yield* getIncludedSpent(
            userId,
            periodStart(subscription)
          )
          yield* db.insert(aiUsageTable).values(usage)
          const overage =
            Math.max(0, before + cost - PRO_INCLUDED_AI_USD) -
            Math.max(0, before - PRO_INCLUDED_AI_USD)
          if (overage <= 0) {
            return false
          }
          yield* db
            .update(creditAccounts)
            .set({ balance: sql`${creditAccounts.balance} - ${overage}` })
            .where(eq(creditAccounts.userId, userId))
          return true
        })
      )
      if (debited) {
        yield* topUpAutomatically(userId)
      }
    }),
  }
})

export class Credits extends Context.Service<
  Credits,
  Effect.Success<typeof make>
>()('billing/Credits') {
  static readonly layer = Layer.effect(this, make)
}
