import { NodeRedis } from '@effect/platform-node'
import {
  aiUsage as aiUsageTable,
  creditAccounts,
  creditTopUps,
} from '@tamery/db/schema'
import {
  CREDIT_TOP_UP,
  PRO_INCLUDED_AI_USD,
  topUpChargeCents,
} from '@tamery/shared/credits'
import { and, desc, eq, gt, isNotNull, isNull, lt, sql, sum } from 'drizzle-orm'
import { Cause, Context, Effect, Layer } from 'effect'
import { v7 } from 'uuid'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { getStripeCustomerId } from './customer'
import { PaidCallsBusy } from './errors'
import type { Subscription } from './subscription'
import { Subscriptions } from './subscription'

const MONTH_MS = 30 * 24 * 60 * 60 * 1000

const PAID_CALLS_AT_ONCE = 4
const PAID_CALL_MS = 15 * 60 * 1000

const paidCallsKey = (userId: string) => `credits:paid-calls:${userId}`

export const CREDITS_PAYMENT_KIND = 'ai_credits'

const periodStart = (subscription: Subscription) =>
  new Date(
    Math.max(subscription?.periodStart?.getTime() ?? 0, Date.now() - MONTH_MS)
  )

const make = Effect.gen(function* makeCredits() {
  const db = yield* Db
  const { client: redis } = yield* NodeRedis.NodeRedis
  const stripe = yield* Stripe
  const subscriptions = yield* Subscriptions

  const getIncludedSpent = (userId: string, since: Date) =>
    db
      .use((query) =>
        query
          .select({ cost: sum(aiUsageTable.cost).mapWith(Number) })
          .from(aiUsageTable)
          .where(
            and(
              eq(aiUsageTable.userId, userId),
              eq(aiUsageTable.ownKey, false),
              gt(aiUsageTable.createdAt, since)
            )
          )
      )
      .pipe(Effect.map(([spent]) => spent?.cost ?? 0))

  const getAccount = (userId: string) =>
    db
      .use((query) =>
        query
          .select()
          .from(creditAccounts)
          .where(eq(creditAccounts.userId, userId))
      )
      .pipe(Effect.map(([account]) => account ?? null))

  const failAutoTopUp = (userId: string, attemptId: string) =>
    db.use((query) =>
      query
        .update(creditAccounts)
        .set({
          autoTopUpAttemptId: null,
          autoTopUpEnabled: false,
          autoTopUpFailedAt: new Date(),
        })
        .where(
          and(
            eq(creditAccounts.userId, userId),
            eq(creditAccounts.autoTopUpAttemptId, attemptId)
          )
        )
    )

  // WARN: Uninterruptible: a disconnect between claiming the attempt and charging or releasing it would block every later auto top-up.
  const topUpAutomatically = Effect.fn(function* topUpAutomatically(
    userId: string
  ) {
    if (!stripe) {
      return
    }
    const attemptId = v7()
    const [account] = yield* db.use((query) =>
      query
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
    )
    const paymentMethod = account?.autoTopUpPaymentMethodId
    if (!(account && paymentMethod)) {
      return
    }
    const intent = yield* getStripeCustomerId(db, stripe, userId).pipe(
      Effect.flatMap((customer) =>
        Effect.promise(() =>
          stripe.paymentIntents.create(
            {
              amount: topUpChargeCents(account.autoTopUpAmount),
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
            { idempotencyKey: attemptId }
          )
        )
      ),
      Effect.catchCause((cause) =>
        Effect.sync(() => {
          const error = Cause.squash(cause)
          console.error(`auto top-up for ${userId} failed`, {
            type: error instanceof Error ? error.name : typeof error,
          })
          return null
        })
      )
    )
    if (!(intent && ['processing', 'succeeded'].includes(intent.status))) {
      yield* failAutoTopUp(userId, attemptId)
    }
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
      const balance = account?.balance ?? 0
      return balance > 0 || (balance === 0 && spent < PRO_INCLUDED_AI_USD)
    }),
    credit: (topUp: {
      amount: number
      attemptId: string | null
      paymentIntentId: string
      paymentMethodId: string | null
      userId: string
    }) =>
      db.transaction(
        Effect.gen(function* credit() {
          const [inserted] = yield* db.use((query) =>
            query
              .insert(creditTopUps)
              .values({
                amount: topUp.amount,
                automatic: !!topUp.attemptId,
                stripePaymentIntentId: topUp.paymentIntentId,
                userId: topUp.userId,
              })
              .onConflictDoNothing()
              .returning({ id: creditTopUps.id })
          )
          if (!inserted) {
            return
          }
          yield* db.use((query) =>
            query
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
          )
        })
      ),
    failAutoTopUp,
    get: Effect.fn(function* get(userId: string) {
      const since = periodStart(yield* subscriptions.get(userId))
      const [spent, account, topUps] = yield* Effect.all(
        [
          getIncludedSpent(userId, since),
          getAccount(userId),
          db.use((query) =>
            query
              .select({
                amount: creditTopUps.amount,
                automatic: creditTopUps.automatic,
                createdAt: creditTopUps.createdAt,
                id: creditTopUps.id,
              })
              .from(creditTopUps)
              .where(eq(creditTopUps.userId, userId))
              .orderBy(desc(creditTopUps.createdAt))
              .limit(20)
          ),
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
    hold,
    inPaidSlot: <A, E, R>(userId: string, run: Effect.Effect<A, E, R>) =>
      Effect.acquireUseRelease(
        Effect.gen(function* takeSlot() {
          const callId = v7()
          if (!(yield* hold(userId, callId))) {
            return yield* new PaidCallsBusy()
          }
          return callId
        }),
        () => run,
        (callId) => release(userId, callId)
      ),
    release,
    reverse: (paymentIntentId: string, share: number, won = false) =>
      db.transaction(
        Effect.gen(function* reverse() {
          const [topUp] = yield* db.use((query) =>
            query
              .select()
              .from(creditTopUps)
              .where(eq(creditTopUps.stripePaymentIntentId, paymentIntentId))
              .for('update')
          )
          if (!topUp) {
            return false
          }
          const target = topUp.amount * Math.min(share, 1)
          const reversed = won ? target : Math.max(target, topUp.reversed)
          const taken = reversed - topUp.reversed
          if (taken === 0) {
            return true
          }
          yield* db.use(async (query) => {
            await query
              .update(creditTopUps)
              .set({ reversed })
              .where(eq(creditTopUps.id, topUp.id))
            await query
              .update(creditAccounts)
              .set({ balance: sql`${creditAccounts.balance} - ${taken}` })
              .where(eq(creditAccounts.userId, topUp.userId))
          })
          return true
        })
      ),
    setAutoTopUp: Effect.fn(function* setAutoTopUp(
      userId: string,
      settings: { amount: number; enabled: boolean; threshold: number }
    ) {
      const account = yield* getAccount(userId)
      if (settings.enabled && !account?.autoTopUpPaymentMethodId) {
        return false
      }
      const values = {
        autoTopUpAmount: settings.amount,
        autoTopUpEnabled: settings.enabled,
        autoTopUpFailedAt: null,
        autoTopUpThreshold: settings.threshold,
      }
      yield* db.use((query) =>
        query
          .insert(creditAccounts)
          .values({ ...values, userId })
          .onConflictDoUpdate({ set: values, target: creditAccounts.userId })
      )
      yield* topUpAutomatically(userId)
      return true
    }),
    settle: Effect.fn(function* settle(
      usage: typeof aiUsageTable.$inferInsert
    ) {
      const { cost, userId } = usage
      const subscription =
        cost && !usage.ownKey ? yield* subscriptions.get(userId) : null
      if (!(cost && subscription)) {
        yield* db.use((query) => query.insert(aiUsageTable).values(usage))
        return
      }
      const debited = yield* db.transaction(
        Effect.gen(function* debit() {
          yield* db.use(async (query) => {
            await query
              .insert(creditAccounts)
              .values({ userId })
              .onConflictDoNothing()
            await query
              .select({ id: creditAccounts.id })
              .from(creditAccounts)
              .where(eq(creditAccounts.userId, userId))
              .for('update')
          })
          const before = yield* getIncludedSpent(
            userId,
            periodStart(subscription)
          )
          yield* db.use((query) => query.insert(aiUsageTable).values(usage))
          const overage =
            Math.max(0, before + cost - PRO_INCLUDED_AI_USD) -
            Math.max(0, before - PRO_INCLUDED_AI_USD)
          if (overage <= 0) {
            return false
          }
          yield* db.use((query) =>
            query
              .update(creditAccounts)
              .set({ balance: sql`${creditAccounts.balance} - ${overage}` })
              .where(eq(creditAccounts.userId, userId))
          )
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
