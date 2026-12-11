import { beforeEach, expect, mock, test } from 'bun:test'

import { AiFeature } from '@tamery/ai/usage'
import { addMonths } from 'date-fns'
import { eq } from 'drizzle-orm'
import { Effect, Latch, Layer, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'
import { TestClock } from 'effect/testing'
import { Stripe as StripeClient } from 'stripe'

import '~/test-database'

let subscription: {
  period?: string
  periodEnd?: Date
  periodStart: Date | null
} | null = null
const createIntent = mock(() =>
  Promise.resolve({ status: 'succeeded' } as Intent)
)
mock.module('./customer', () => ({
  getStripeCustomerId: () => Effect.succeed('cus_test'),
}))
interface Intent {
  id?: string
  last_payment_error?: { type: string }
  metadata?: Record<string, string>
  status: string
}
let found: Intent[] = []
const searchIntents = mock(() => Promise.resolve({ data: found }))
const stripe = {
  paymentIntents: { create: createIntent, search: searchIntents },
}

const { db } = await import('@tamery/db')
const { aiUsage, creditAccounts, users } = await import('@tamery/db/schema')
const { Credits, getIncludedResetsAt, getIncludedSince } =
  await import('./credits')
const { Subscriptions } = await import('./subscription')
const { Db } = await import('~/platform/db')
const { NodeRedis } = await import('@effect/platform-node')
const { Stripe } = await import('~/platform/stripe')
const credits = await ManagedRuntime.make(
  Credits.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(NodeRedis.NodeRedis, {} as never),
        Layer.succeed(Stripe, stripe as never),
        Layer.succeed(Subscriptions, {
          get: () => Effect.sync(() => subscription),
        } as never)
      )
    )
  )
).runPromise(Credits)
const run = Effect.runPromise

let userId = ''

beforeEach(async () => {
  createIntent.mockClear()
  searchIntents.mockClear()
  found = []
  subscription = { periodStart: new Date(Date.now() - 60_000) }
  await db.execute('TRUNCATE users CASCADE')
  userId = SecureRandom.uuidV7Unsafe()
  const email = `${userId}@tamery.test`
  await db
    .insert(users)
    .values({ email, id: userId, name: email, normalizedEmail: email })
})

const declined = () =>
  new StripeClient.errors.StripeCardError({
    message: 'card_declined',
    type: 'card_error',
  })

const call = (cost: number, ownKey = false, feature = AiFeature.Chat) =>
  run(
    credits.settle({
      cost,
      feature,
      model: 'test',
      ownKey,
      userId,
    })
  )

const topUp = (
  paymentIntentId: string,
  amount: number,
  attemptId: string | null = null
) =>
  run(
    credits.credit({
      amount,
      attemptId,
      paymentIntentId,
      paymentMethodId: 'pm_card',
      userId,
    })
  )

const account = async () => {
  const [row] = await db
    .select()
    .from(creditAccounts)
    .where(eq(creditAccounts.userId, userId))
  return row
}

const attempt = async () => {
  const row = await account()
  return row?.autoTopUpAttemptId
}

const ageAttempt = async () => {
  const old = await Effect.runPromise(
    TestClock.setTime(Date.now() - 2 * 24 * 60 * 60 * 1000).pipe(
      Effect.andThen(
        SecureRandom.make(SecureRandom.randomBytesUnsafe).uuidV7()
      ),
      Effect.provide(TestClock.layer())
    )
  )
  await db
    .update(creditAccounts)
    .set({ autoTopUpAttemptId: old, autoTopUpCheckedAt: null })
    .where(eq(creditAccounts.userId, userId))
  return old
}

const checkLater = () =>
  db
    .update(creditAccounts)
    .set({ autoTopUpCheckedAt: new Date(Date.now() - 11 * 60 * 1000) })
    .where(eq(creditAccounts.userId, userId))

const charged = (id: string, amount: number) => ({
  id,
  metadata: { amount: String(amount) },
  status: 'succeeded',
})

const balance = async () => {
  const state = await run(credits.get(userId))
  return state.balance
}

test('parallel calls past the budget each pay only their own overage', async () => {
  await topUp('pi_first', 1)
  await call(4.8)

  await Promise.all([call(0.15), call(0.15), call(0.15)])

  expect(await balance()).toBeCloseTo(0.75, 8)
})

test('without credits the overage becomes debt that refuses AI', async () => {
  await call(4.8)

  await Promise.all([call(0.15), call(0.15)])

  expect(await balance()).toBeCloseTo(-0.1, 8)
  expect(await run(credits.canUseAi(userId, subscription as never))).toBe(false)
})

test("a new period's included amount covers a debt until it is spent", async () => {
  await call(5.5)
  subscription = { periodStart: new Date() }

  expect(await balance()).toBeCloseTo(-0.5, 8)
  expect(await run(credits.canUseAi(userId, subscription as never))).toBe(true)

  await call(4.6)
  expect(await run(credits.canUseAi(userId, subscription as never))).toBe(false)
})

test("a debt is paid once from the next period's included amount, never again from a top-up", async () => {
  await call(5.5)
  subscription = { periodStart: new Date() }

  await call(1)
  expect(await balance()).toBeCloseTo(0, 8)
  const { included } = await run(credits.get(userId))
  expect(included.spent).toBeCloseTo(1.5, 8)

  await topUp('pi_after_debt', 10)
  expect(await balance()).toBeCloseTo(10, 8)
})

test('a monthly plan spends its included amount over the period Stripe bills', () => {
  const periodStart = new Date('2026-02-28T12:00:00Z')
  const monthly = {
    period: 'monthly',
    periodEnd: new Date('2026-03-31T12:00:00Z'),
    periodStart,
  } as never

  expect(getIncludedSince(monthly, new Date('2026-03-28T13:00:00Z'))).toEqual(
    periodStart
  )
})

test('the included amount resets where billing starts its next window, in UTC', () => {
  const monthly = {
    period: 'monthly',
    periodEnd: new Date('2026-03-31T12:00:00Z'),
    periodStart: new Date('2026-02-28T12:00:00Z'),
  } as never
  const since = new Date('2026-01-31T00:00:00Z')

  expect(
    getIncludedResetsAt(monthly, new Date('2026-02-28T12:00:00Z'))
  ).toEqual(new Date('2026-03-31T12:00:00Z'))
  expect(getIncludedResetsAt(null as never, since)).toEqual(
    new Date('2026-02-28T00:00:00Z')
  )
})

test('a monthly plan past its period end, before the renewal webhook, starts its window where the renewed period will', () => {
  const monthly = {
    period: 'monthly',
    periodEnd: new Date('2026-03-31T12:00:00Z'),
    periodStart: new Date('2026-02-28T12:00:00Z'),
  } as never

  expect(getIncludedSince(monthly, new Date('2026-03-31T12:00:05Z'))).toEqual(
    new Date('2026-03-31T12:00:00Z')
  )
})

test('a debt the included amount paid before the renewal webhook stays paid after it', async () => {
  const periodStart = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
  subscription = {
    period: 'monthly',
    periodEnd: new Date(Date.now() + 24 * 60 * 60 * 1000),
    periodStart,
  }
  await call(8)
  await Bun.sleep(5)
  const periodEnd = new Date()
  await Bun.sleep(5)
  subscription = { period: 'monthly', periodEnd, periodStart }

  await call(0.01)
  expect(await balance()).toBeCloseTo(0, 8)

  subscription = {
    period: 'monthly',
    periodEnd: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
    periodStart: periodEnd,
  }
  const { included } = await run(credits.get(userId))
  expect(included.spent).toBeCloseTo(3.01, 8)
})

const yearly = (iso: string) =>
  ({
    period: 'yearly',
    periodEnd: null,
    periodStart: new Date(iso),
  }) as never

test('a yearly plan resets its included amount on monthly anniversaries in UTC, never in the future', () => {
  expect(
    getIncludedSince(
      yearly('2026-01-31T12:00:00Z'),
      new Date('2026-02-28T11:59:59Z')
    )
  ).toEqual(new Date('2026-01-31T12:00:00Z'))
  expect(
    getIncludedSince(
      yearly('2026-01-31T12:00:00Z'),
      new Date('2026-03-30T00:00:00Z')
    )
  ).toEqual(new Date('2026-02-28T12:00:00Z'))
  expect(
    getIncludedSince(
      yearly('2026-01-31T12:00:00Z'),
      new Date('2026-03-31T12:00:00Z')
    )
  ).toEqual(new Date('2026-03-31T12:00:00Z'))
  expect(
    getIncludedSince(
      yearly('2027-01-29T00:00:00Z'),
      new Date('2028-02-29T06:00:00Z')
    )
  ).toEqual(new Date('2028-02-29T00:00:00Z'))
})

test('a yearly plan anchored on the 31st resets at the anniversary hour on the 30th of a short month', () => {
  expect(
    getIncludedSince(
      yearly('2026-01-31T12:00:00Z'),
      new Date('2026-04-30T13:00:00Z')
    )
  ).toEqual(new Date('2026-04-30T12:00:00Z'))
})

test('the included budget resets on the monthly anniversary of the period start', async () => {
  const periodStart = new Date(Date.now() - 40 * 24 * 60 * 60 * 1000)
  subscription = { periodStart }
  await db.insert(aiUsage).values({
    cost: 5,
    createdAt: new Date(Date.now() - 39 * 24 * 60 * 60 * 1000),
    feature: AiFeature.Chat,
    model: 'test',
    ownKey: false,
    userId,
  })

  const { included } = await run(credits.get(userId))

  expect(included).toEqual({
    budget: 5,
    resetsAt: addMonths(periodStart, 2),
    since: addMonths(periodStart, 1),
    spent: 0,
  })
})

test('connection diagnosis is recorded but never spends the budget or credits', async () => {
  await call(6, false, AiFeature.DiagnoseConnection)

  expect(await account()).toBeUndefined()
  expect(await db.$count(aiUsage, eq(aiUsage.userId, userId))).toBe(1)
  const { included } = await run(credits.get(userId))
  expect(included.spent).toBe(0)
})

test('Free usage and own-key calls spend no credits', async () => {
  await call(6, true)
  subscription = null
  await call(6)

  expect(await account()).toBeUndefined()
  expect(await db.$count(aiUsage, eq(aiUsage.userId, userId))).toBe(2)
  expect(await run(credits.canUseAi(userId, null))).toBe(false)
})

test('a payment intent credits once and covers debt', async () => {
  await call(5.5)

  await Promise.all([topUp('pi_manual', 10), topUp('pi_manual', 10)])

  expect(await balance()).toBeCloseTo(9.5, 8)
  expect(await run(credits.canUseAi(userId, subscription as never))).toBe(true)
})

test('a refund and a dispute take back each share once', async () => {
  await topUp('pi_refunded', 10)

  await run(credits.reverse('pi_refunded', 0.5))
  await run(credits.reverse('pi_refunded', 0.5))
  expect(await balance()).toBeCloseTo(5, 8)

  await run(credits.reverse('pi_refunded', 1))
  await run(credits.reverse('pi_refunded', 1))
  expect(await balance()).toBeCloseTo(0, 8)
})

test('a reversal before its top-up waits for it, and a won dispute gives back the rest', async () => {
  expect(await run(credits.reverse('pi_early', 1))).toBe(false)

  await topUp('pi_disputed', 10)
  await run(credits.reverse('pi_disputed', 0.25))
  await run(credits.reverse('pi_disputed', 1))
  expect(await balance()).toBeCloseTo(0, 8)

  expect(await run(credits.reverse('pi_disputed', 0.25, true))).toBe(true)
  expect(await balance()).toBeCloseTo(7.5, 8)
})

test('auto top-up charges one attempt at a time and only its own payment ends it', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, {
      amount: 20,
      enabled: true,
      threshold: 5,
    })
  )
  await call(5)

  await Promise.all([call(0.6), call(0.6), call(0.6)])

  expect(createIntent).toHaveBeenCalledTimes(1)
  const attemptId = (await attempt()) ?? null
  expect(attemptId).toBeTruthy()
  expect(createIntent.mock.calls[0]).toMatchObject([
    { amount: 2100, off_session: true, payment_method: 'pm_card' },
    { idempotencyKey: attemptId },
  ] as never)

  await topUp('pi_manual', 10)
  await call(0.1)
  expect(createIntent).toHaveBeenCalledTimes(1)
  expect(await attempt()).toBe(attemptId)

  await topUp('pi_automatic', 20, attemptId)
  expect(await attempt()).toBeNull()
  const { autoTopUp } = await run(credits.get(userId))
  expect(autoTopUp.enabled).toBe(true)
})

test('a declined auto top-up turns auto top-up off', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, {
      amount: 20,
      enabled: true,
      threshold: 5,
    })
  )
  createIntent.mockImplementationOnce(() => Promise.reject(declined()))

  await call(7)

  expect(createIntent).toHaveBeenCalledTimes(1)
  const { autoTopUp } = await run(credits.get(userId))
  expect(autoTopUp.enabled).toBe(false)
  expect(autoTopUp.failedAt).not.toBeNull()
})

test('a charge whose response was lost is repeated under its own key with its own amount, and credited when it went through', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, { amount: 20, enabled: true, threshold: 5 })
  )
  createIntent.mockImplementationOnce(() =>
    Promise.reject(
      new StripeClient.errors.StripeConnectionError({
        message: 'timed out',
        type: 'api_error',
      })
    )
  )

  await call(7)
  await call(0.1)
  expect(createIntent).toHaveBeenCalledTimes(1)
  const lost = await attempt()
  expect(lost).toBeTruthy()

  await run(
    credits.setAutoTopUp(userId, { amount: 30, enabled: true, threshold: 5 })
  )
  await checkLater()
  createIntent.mockImplementationOnce(() =>
    Promise.resolve(charged('pi_lost', 20))
  )
  await call(0.1)

  expect(createIntent).toHaveBeenCalledTimes(2)
  expect(createIntent.mock.calls[1]).toEqual(createIntent.mock.calls[0])
  expect(searchIntents).not.toHaveBeenCalled()
  expect(await attempt()).toBeNull()
  expect(await balance()).toBeCloseTo(23.8, 8)

  await topUp('pi_lost', 20, lost ?? null)
  expect(await balance()).toBeCloseTo(23.8, 8)
})

test('an old attempt whose webhook was lost is credited from Stripe once, and Stripe is asked at most once per check interval', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, { amount: 20, enabled: true, threshold: 5 })
  )
  await call(7)
  const lost = await ageAttempt()
  found = [{ status: 'processing' }]

  await Promise.all([call(0.1), call(0.1), call(0.1)])
  await call(0.1)
  expect(searchIntents).toHaveBeenCalledTimes(1)
  expect(await attempt()).toBe(lost)

  await checkLater()
  found = [charged('pi_found', 20)]
  await call(0.1)

  expect(searchIntents).toHaveBeenCalledTimes(2)
  expect(createIntent).toHaveBeenCalledTimes(1)
  expect(await attempt()).toBeNull()
  expect(await balance()).toBeCloseTo(23.5, 8)
})

test('an attempt Stripe declined turns auto top-up off when it is checked', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, { amount: 20, enabled: true, threshold: 5 })
  )
  await call(7)
  await ageAttempt()
  found = [
    {
      last_payment_error: { type: 'card_error' },
      status: 'requires_payment_method',
    },
  ]

  await call(0.1)

  expect(createIntent).toHaveBeenCalledTimes(1)
  expect(await attempt()).toBeNull()
  const { autoTopUp } = await run(credits.get(userId))
  expect(autoTopUp.enabled).toBe(false)
})

test('turning auto top-up on says whether it charged, and replaces a stuck attempt only once Stripe shows no charge', async () => {
  await topUp('pi_first', 6)
  await call(9)
  const stuck = await ageAttempt()
  const settings = { amount: 20, enabled: true, threshold: 5 }

  found = [{ status: 'processing' }]
  expect(await run(credits.setAutoTopUp(userId, settings))).toEqual({
    charging: false,
  })
  expect(await attempt()).toBe(stuck)

  await checkLater()
  found = []
  expect(await run(credits.setAutoTopUp(userId, settings))).toEqual({
    charging: true,
  })
  const replaced = await attempt()
  expect(replaced).not.toBe(stuck)
  expect(await run(credits.setAutoTopUp(userId, settings))).toEqual({
    charging: false,
  })
  expect(createIntent).toHaveBeenCalledTimes(1)

  await topUp('pi_late', 20, stuck)
  expect(await attempt()).toBe(replaced)
})

test('a disconnect during an auto top-up charge still settles the attempt', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, {
      amount: 20,
      enabled: true,
      threshold: 5,
    })
  )
  const charging = Latch.makeUnsafe()
  const declining = Latch.makeUnsafe()
  createIntent.mockImplementationOnce(async () => {
    charging.openUnsafe()
    await run(declining.await)
    throw declined()
  })
  const disconnect = new AbortController()

  const settling = Effect.runPromiseExit(
    credits.settle({
      cost: 7,
      feature: AiFeature.Chat,
      model: 'test',
      ownKey: false,
      userId,
    }),
    { signal: disconnect.signal }
  )
  await run(charging.await)
  disconnect.abort()
  declining.openUnsafe()
  await settling

  expect(await attempt()).toBeNull()
  const { autoTopUp } = await run(credits.get(userId))
  expect(autoTopUp.failedAt).not.toBeNull()
})

test('auto top-up turns on only with a card from a top-up, and off without one', async () => {
  const settings = { amount: 20, threshold: 5 }

  expect(
    await run(credits.setAutoTopUp(userId, { ...settings, enabled: true }))
  ).toBeNull()
  expect(
    await run(credits.setAutoTopUp(userId, { ...settings, enabled: false }))
  ).toEqual({ charging: false })
})
