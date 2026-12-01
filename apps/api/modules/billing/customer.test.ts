import { beforeAll, beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import { eq } from 'drizzle-orm'
import { Effect, ManagedRuntime } from 'effect'
import { Client } from 'pg'
import { v7 } from 'uuid'

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/tamery_test'

Object.assign(process.env, { DATABASE_URL })

const database = new URL(DATABASE_URL)
const admin = new Client({
  connectionString: Object.assign(new URL(DATABASE_URL), {
    pathname: '/postgres',
  }).href,
})
await admin.connect()
const { rowCount } = await admin.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [database.pathname.slice(1)]
)
if (!rowCount) {
  await admin.query(`CREATE DATABASE "${database.pathname.slice(1)}"`)
}
await admin.end()

const { db: promiseDb } = await import('@tamery/db')
const { users } = await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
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

beforeAll(async () => {
  await migrate(promiseDb, {
    migrationsFolder: new URL(
      '../../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

let userId = ''

beforeEach(async () => {
  create.mockClear()
  userId = v7()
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
