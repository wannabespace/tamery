import { beforeEach, expect, mock, test } from 'bun:test'

import { AiFeature } from '@tamery/ai/usage'
import { addMonths } from 'date-fns'
import { eq } from 'drizzle-orm'
import { Effect, Fiber, Layer, ManagedRuntime } from 'effect'
import { Stripe as StripeClient } from 'stripe'
import { v7 } from 'uuid'

import '~/test-database'

let subscription: { periodStart: Date | null } | null = null
const createIntent = mock(() =>
  Promise.resolve({ status: 'succeeded' } as { status: string })
)
mock.module('./customer', () => ({
  getStripeCustomerId: () => Effect.succeed('cus_test'),
}))
const stripe = { paymentIntents: { create: createIntent } }

const { db } = await import('@tamery/db')
const { aiUsage, creditAccounts, users } = await import('@tamery/db/schema')
const { Credits } = await import('./credits')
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
  subscription = { periodStart: new Date(Date.now() - 60_000) }
  await db.execute('TRUNCATE users CASCADE')
  userId = v7()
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

test('a Stripe outage ends the attempt but keeps auto top-up on, so the next debit retries', async () => {
  await topUp('pi_first', 6)
  await run(
    credits.setAutoTopUp(userId, { amount: 20, enabled: true, threshold: 5 })
  )
  createIntent.mockImplementationOnce(() =>
    Promise.reject(
      new StripeClient.errors.StripeAPIError({
        message: 'down',
        type: 'api_error',
      })
    )
  )

  await call(7)
  await call(0.1)

  expect(createIntent).toHaveBeenCalledTimes(2)
  const { autoTopUp } = await run(credits.get(userId))
  expect(autoTopUp).toMatchObject({ enabled: true, failedAt: null })
})

test('turning auto top-up on says whether it charged, and replaces an attempt stuck for a day', async () => {
  await topUp('pi_first', 6)
  await call(9)
  const stuck = v7({ msecs: Date.now() - 2 * 24 * 60 * 60 * 1000 })
  await db
    .update(creditAccounts)
    .set({ autoTopUpAttemptId: stuck })
    .where(eq(creditAccounts.userId, userId))

  const settings = { amount: 20, enabled: true, threshold: 5 }
  expect(await run(credits.setAutoTopUp(userId, settings))).toEqual({
    charging: true,
  })
  expect(await attempt()).not.toBe(stuck)
  expect(await run(credits.setAutoTopUp(userId, settings))).toEqual({
    charging: false,
  })
  expect(createIntent).toHaveBeenCalledTimes(1)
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
  createIntent.mockImplementationOnce(async () => {
    await Bun.sleep(20)
    throw declined()
  })

  const settling = Effect.runFork(
    credits.settle({
      cost: 7,
      feature: AiFeature.Chat,
      model: 'test',
      ownKey: false,
      userId,
    })
  )
  while (createIntent.mock.calls.length === 0) {
    // oxlint-disable-next-line no-await-in-loop -- polling the fake
    await Bun.sleep(1)
  }
  await run(Fiber.interrupt(settling))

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
