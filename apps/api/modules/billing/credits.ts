import { tz } from '@date-fns/tz'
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
} from '@tamery/shared/billing/credits'
import { PaidCallsBusy } from '@tamery/shared/errors/billing'
import { addMonths, differenceInCalendarMonths } from 'date-fns'
import {
  and,
  desc,
  eq,
  gt,
  isNotNull,
  isNull,
  lt,
  ne,
  or,
  sql,
  sum,
} from 'drizzle-orm'
import { Cause, Context, Effect, Exit, Layer } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { Stripe as StripeClient } from 'stripe'

import { Db } from '~/platform/db'
import { Stripe } from '~/platform/stripe'

import { getStripeCustomerId } from './customer'
import { STRIPE_UNDER_LOCK } from './lock'
import type { Subscription } from './subscription'
import { Subscriptions } from './subscription'

const RECONCILE_ATTEMPT_MS = 10 * 60 * 1000
const REPLAY_ATTEMPT_MS = 23 * 60 * 60 * 1000

const PAID_CALLS_AT_ONCE = 4
const PAID_CALL_MS = 15 * 60 * 1000

const paidCallsKey = (userId: string) => `credits:paid-calls:${userId}`

export const CREDITS_PAYMENT_KIND = 'ai_credits'

const CHARGED_STATUSES = new Set(['processing', 'succeeded'])

const inUtc = { in: tz('UTC') }

export const getIncludedSince = (subscription: Subscription, now: Date) => {
  if (
    subscription?.period === 'monthly' &&
    subscription.periodStart &&
    subscription.periodEnd &&
    now < subscription.periodEnd
  ) {
    return subscription.periodStart
  }
  // WARN(race): A monthly plan past its period end waits for the renewal webhook, so its window starts at that end, as the renewed period will.
  const anchor =
    (subscription?.period === 'monthly' && subscription.periodEnd) ||
    subscription?.periodStart ||
    new Date(0)
  const months = differenceInCalendarMonths(now, anchor, inUtc)
  const since = addMonths(anchor, months, inUtc)
  return new Date(since > now ? addMonths(anchor, months - 1, inUtc) : since)
}

export const getIncludedResetsAt = (subscription: Subscription, since: Date) =>
  subscription?.period === 'monthly' &&
  subscription.periodEnd &&
  since < subscription.periodEnd
    ? subscription.periodEnd
    : new Date(addMonths(since, 1, inUtc))

const getDebtCovered = (
  account: typeof creditAccounts.$inferSelect | null,
  since: Date
) =>
  account?.debtCoveredSince && account.debtCoveredSince >= since
    ? account.debtCovered
    : 0

const getUuidV7Time = (id: string) =>
  Number.parseInt(id.slice(0, 8) + id.slice(9, 13), 16)

const make = Effect.gen(function* makeCredits() {
  const db = yield* Db
  const { client: redis } = yield* NodeRedis.NodeRedis
  const stripe = yield* Stripe
  const subscriptions = yield* Subscriptions

  const getUsageSpent = (userId: string, since: Date) =>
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

  const getIncludedSpent = (
    userId: string,
    account: typeof creditAccounts.$inferSelect | null,
    since: Date
  ) =>
    getUsageSpent(userId, since).pipe(
      Effect.map((spent) => spent + getDebtCovered(account, since))
    )

  const hasUser = (userId: string) =>
    db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.id, userId))
      .for('key share')
      .pipe(Effect.map(([user]) => !!user))

  const credit = (topUp: {
    amount: number
    attemptId: string | null
    paymentIntentId: string
    paymentMethodId: string | null
    userId: string
  }) =>
    db.transaction(() =>
      Effect.gen(function* creditTopUp() {
        if (!(yield* hasUser(topUp.userId))) {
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
    )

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

  const charge = Effect.fn(function* charge(
    client: StripeClient,
    userId: string,
    attempt: { amount: number; id: string; paymentMethod: string }
  ) {
    const exit = yield* getStripeCustomerId(db, client, userId).pipe(
      Effect.flatMap((customer) =>
        Effect.promise(() =>
          client.paymentIntents.create(
            {
              amount: topUpChargeCents(attempt.amount),
              automatic_payment_methods: {
                allow_redirects: 'never',
                enabled: true,
              },
              confirm: true,
              currency: 'usd',
              customer,
              description: `Tamery AI credits (auto top-up), including a ${CREDIT_TOP_UP.fee * 100}% fee`,
              metadata: {
                amount: String(attempt.amount),
                attemptId: attempt.id,
                kind: CREDITS_PAYMENT_KIND,
                userId,
              },
              off_session: true,
              payment_method: attempt.paymentMethod,
            },
            { ...STRIPE_UNDER_LOCK, idempotencyKey: attempt.id }
          )
        )
      ),
      Effect.exit
    )
    if (Exit.isSuccess(exit) && CHARGED_STATUSES.has(exit.value.status)) {
      return exit.value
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
    // WARN(race): A timeout or a 5xx may hide a charge that went through, so the attempt stays until `reconcileAttempt` reads Stripe.
    if (!error || error instanceof StripeClient.errors.StripeCardError) {
      yield* failAutoTopUp(userId, attempt.id)
    }
    return null
  })

  const findAttempt = Effect.fn(function* findAttempt(
    client: StripeClient,
    userId: string,
    attemptId: string
  ) {
    const { data } = yield* Effect.promise(() =>
      client.paymentIntents.search(
        { query: `metadata['attemptId']:'${attemptId}'` },
        STRIPE_UNDER_LOCK
      )
    )
    const [intent] = data
    if (intent && CHARGED_STATUSES.has(intent.status)) {
      return intent
    }
    yield* failAutoTopUp(
      userId,
      attemptId,
      intent?.last_payment_error?.type === 'card_error'
    )
    return null
  })

  // WARN(contract): Only Stripe ends an unknown attempt: within its key's 24 hours a repeat under the key returns the first outcome; later, search finds it.
  const reconcileAttempt = Effect.fn(function* reconcileAttempt(
    client: StripeClient,
    userId: string,
    attemptId: string
  ) {
    const [account] = yield* db
      .update(creditAccounts)
      .set({ autoTopUpCheckedAt: new Date() })
      .where(
        and(
          eq(creditAccounts.userId, userId),
          eq(creditAccounts.autoTopUpAttemptId, attemptId),
          or(
            isNull(creditAccounts.autoTopUpCheckedAt),
            lt(
              creditAccounts.autoTopUpCheckedAt,
              new Date(Date.now() - RECONCILE_ATTEMPT_MS)
            )
          )
        )
      )
      .returning()
    if (!account) {
      return
    }
    const amount = account.autoTopUpAttemptAmount
    const paymentMethod = account.autoTopUpAttemptPaymentMethodId
    const intent =
      amount !== null &&
      paymentMethod &&
      Date.now() - getUuidV7Time(attemptId) < REPLAY_ATTEMPT_MS
        ? yield* charge(client, userId, {
            amount,
            id: attemptId,
            paymentMethod,
          })
        : yield* findAttempt(client, userId, attemptId)
    // WARN(race): The webhook may never come, so a charge found here is credited now; the payment intent id keeps the webhook from crediting it again.
    if (intent?.status === 'succeeded') {
      yield* credit({
        amount: Number(intent.metadata.amount),
        attemptId,
        paymentIntentId: intent.id,
        paymentMethodId: null,
        userId,
      })
    }
  })

  // WARN(race): Uninterruptible: a disconnect between claiming the attempt and charging or releasing it would block every later auto top-up.
  const topUpAutomatically = Effect.fn(function* topUpAutomatically(
    userId: string
  ) {
    if (!stripe) {
      return false
    }
    const pending = (yield* getAccount(userId))?.autoTopUpAttemptId
    if (pending) {
      const reconciled = yield* reconcileAttempt(stripe, userId, pending).pipe(
        Effect.exit
      )
      if (Exit.isFailure(reconciled)) {
        yield* Effect.logError(`auto top-up check for ${userId} failed`)
        return false
      }
    }
    const attemptId = SecureRandom.uuidV7Unsafe()
    const [account] = yield* db
      .update(creditAccounts)
      .set({
        autoTopUpAttemptAmount: creditAccounts.autoTopUpAmount,
        autoTopUpAttemptId: attemptId,
        autoTopUpAttemptPaymentMethodId:
          creditAccounts.autoTopUpPaymentMethodId,
        autoTopUpCheckedAt: new Date(),
      })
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
    return !!(yield* charge(stripe, userId, {
      amount: account.autoTopUpAmount,
      id: attemptId,
      paymentMethod,
    }))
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

  const takeSlot = Effect.fn(function* takeSlot(userId: string) {
    const callId = SecureRandom.uuidV7Unsafe()
    if (!(yield* hold(userId, callId))) {
      return yield* new PaidCallsBusy()
    }
    return callId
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
      const account = yield* getAccount(userId)
      const spent = yield* getIncludedSpent(
        userId,
        account,
        getIncludedSince(subscription, new Date())
      )
      return (
        (account?.balance ?? 0) + Math.max(0, PRO_INCLUDED_AI_USD - spent) > 0
      )
    }),
    credit,
    failAutoTopUp,
    get: Effect.fn(function* get(userId: string) {
      const subscription = yield* subscriptions.get(userId)
      const since = getIncludedSince(subscription, new Date())
      const account = yield* getAccount(userId)
      const [spent, topUps] = yield* Effect.all(
        [
          getIncludedSpent(userId, account, since),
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
          resetsAt: getIncludedResetsAt(subscription, since),
          since,
          spent: Math.min(spent, PRO_INCLUDED_AI_USD),
        },
        topUps,
      }
    }),
    hasUser,
    hold,
    inPaidSlot: <A, E, R>(userId: string, run: Effect.Effect<A, E, R>) =>
      Effect.acquireUseRelease(
        takeSlot(userId),
        () => run,
        (callId) => release(userId, callId)
      ),
    paidSlot: (userId: string) =>
      Effect.acquireRelease(takeSlot(userId), (callId) =>
        release(userId, callId)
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
      const values = {
        autoTopUpAmount: settings.amount,
        autoTopUpEnabled: settings.enabled,
        autoTopUpFailedAt: null,
        autoTopUpThreshold: settings.threshold,
      }
      yield* db
        .insert(creditAccounts)
        .values({ ...values, userId })
        .onConflictDoUpdate({ set: values, target: creditAccounts.userId })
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
          const [account = null] = yield* db
            .select()
            .from(creditAccounts)
            .where(eq(creditAccounts.userId, userId))
            .for('update')
          const since = getIncludedSince(subscription, new Date())
          const before = yield* getIncludedSpent(userId, account, since)
          yield* db.insert(aiUsageTable).values(usage)
          const covered = Math.min(
            Math.max(0, -(account?.balance ?? 0)),
            Math.max(0, PRO_INCLUDED_AI_USD - before)
          )
          const spent = before + covered
          const overage =
            Math.max(0, spent + cost - PRO_INCLUDED_AI_USD) -
            Math.max(0, spent - PRO_INCLUDED_AI_USD)
          if (covered <= 0 && overage <= 0) {
            return false
          }
          yield* db
            .update(creditAccounts)
            .set({
              balance: sql`${creditAccounts.balance} + ${covered - overage}`,
              ...(covered > 0 && {
                debtCovered: getDebtCovered(account, since) + covered,
                debtCoveredSince: since,
              }),
            })
            .where(eq(creditAccounts.userId, userId))
          return overage > 0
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
