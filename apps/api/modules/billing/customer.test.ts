import { beforeEach, expect, mock, test } from 'bun:test'

import { eq } from 'drizzle-orm'
import { Effect, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db: promiseDb } = await import('@tamery/db')
const { users } = await import('@tamery/db/schema')
const { getStripeCustomerId } = await import('./customer')
const { Db } = await import('~/platform/db')
const runtime = ManagedRuntime.make(Db.layer)
const db = await runtime.runPromise(Db)

let created = 0
const create = mock(async (_params: unknown, _options: unknown) => {
  created += 1
  const id = `cus_${created}`
  await Bun.sleep(50)
  return { id }
})
const client = { customers: { create } } as never

let userId = ''

beforeEach(async () => {
  create.mockClear()
  userId = SecureRandom.uuidV7Unsafe()
  const email = `${userId}@tamery.test`
  await promiseDb
    .insert(users)
    .values({ email, id: userId, name: email, normalizedEmail: email })
})

const customerId = () => getStripeCustomerId(db, client, userId)

const storedId = async () => {
  const [row] = await promiseDb
    .select({ stripeCustomerId: users.stripeCustomerId })
    .from(users)
    .where(eq(users.id, userId))
  return row?.stripeCustomerId
}

const idempotencyKeys = () => create.mock.calls.map(([, options]) => options)

test('a stored customer id returns without calling Stripe', async () => {
  await promiseDb
    .update(users)
    .set({ stripeCustomerId: 'cus_stored' })
    .where(eq(users.id, userId))

  expect(await runtime.runPromise(customerId())).toBe('cus_stored')
  expect(create).not.toHaveBeenCalled()
})

test('concurrent first calls share one idempotency key and the first stored id', async () => {
  const [first, second] = await runtime.runPromise(
    Effect.all([customerId(), customerId()], { concurrency: 'unbounded' })
  )

  expect(second).toBe(first)
  expect(await storedId()).toBe(first)
  expect(idempotencyKeys()).toEqual([
    { idempotencyKey: `customer:${userId}` },
    { idempotencyKey: `customer:${userId}` },
  ])
})

test('a rolled-back store retries with the same idempotency key', async () => {
  await runtime.runPromiseExit(
    db.transaction(() => Effect.andThen(customerId(), Effect.fail('rollback')))
  )
  expect(await storedId()).toBeNull()

  const id = await runtime.runPromise(customerId())

  expect(await storedId()).toBe(id)
  expect(idempotencyKeys()).toEqual([
    { idempotencyKey: `customer:${userId}` },
    { idempotencyKey: `customer:${userId}` },
  ])
})
