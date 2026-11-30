import { expect, test } from 'bun:test'

import { eq, sql } from 'drizzle-orm'
import { Effect, Fiber, Latch } from 'effect'

import {
  admin,
  connect,
  connectionString,
  holdLock,
  newUser,
  stalledProxy,
  stored,
  users,
} from './test-database'

const CANCEL_CONNECT_TIMEOUT_MS = 5000

const waitForLock = (
  db: ReturnType<typeof connect>['db'],
  lock: Awaited<ReturnType<typeof holdLock>>
) => db.execute(sql`select pg_advisory_xact_lock(${lock.key})`)

test('an interrupted statement is cancelled, its transaction rolled back and its connection freed', async () => {
  const { db, pool } = connect()
  const lock = await holdLock()
  const user = newUser()
  const fiber = Effect.runFork(
    db.transaction(() =>
      Effect.andThen(db.insert(users).values(user), waitForLock(db, lock))
    )
  )
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  expect(await stored(user.id)).toBe(0)
  expect(pool.idleCount).toBe(pool.totalCount)
  await lock.release()
  await pool.end()
})

test('an interrupted caller returns only after its transaction rolled back', async () => {
  const { db, pool } = connect()
  const user = newUser()
  const outcome = await Effect.runPromise(
    Effect.gen(function* interruptBody() {
      const inserted = yield* Latch.make()
      const fiber = yield* db
        .transaction(() =>
          db
            .insert(users)
            .values(user)
            .pipe(Effect.andThen(inserted.open), Effect.andThen(Effect.never))
        )
        .pipe(Effect.forkChild)
      yield* inserted.await
      yield* Fiber.interrupt(fiber)
      return {
        idle: pool.idleCount === pool.totalCount,
        visible: yield* db.$count(users, eq(users.id, user.id)),
      }
    })
  )

  expect(outcome).toEqual({ idle: true, visible: 0 })
  await pool.end()
})

test('a cancel works while the pool is exhausted', async () => {
  const { db, pool } = connect({ connectionTimeoutMillis: 1000, max: 1 })
  const lock = await holdLock()
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  expect(await Effect.runPromise(db.$count(users, sql`false`))).toBe(0)
  await lock.release()
  await pool.end()
})

test('a cancel that cannot connect closes the statement connection instead', async () => {
  await admin.query(`
    DO $$ BEGIN
      IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'drizzle_effect_one') THEN
        CREATE ROLE drizzle_effect_one LOGIN PASSWORD 'one' CONNECTION LIMIT 1;
      END IF;
    END $$
  `)
  const { clientErrors, db, pool } = connect({
    connectionString: Object.assign(new URL(connectionString), {
      password: 'one',
      username: 'drizzle_effect_one',
    }).href,
  })
  const lock = await holdLock()
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(clientErrors.map(({ message }) => message)).toEqual([
    'too many connections for role "drizzle_effect_one"',
  ])
  expect(pool.totalCount).toBe(0)
  await lock.release()
  await pool.end()
})

test(
  'a cancel connection that never answers times out and closes the statement connection',
  async () => {
    const proxy = await stalledProxy()
    const { clientErrors, db, pool } = connect({
      connectionString: proxy.connectionString,
      max: 1,
    })
    const lock = await holdLock()
    const fiber = Effect.runFork(waitForLock(db, lock))
    await lock.untilWaited()
    await Effect.runPromise(Fiber.interrupt(fiber))

    expect(clientErrors).toHaveLength(1)
    expect(pool.totalCount).toBe(0)
    await lock.release()
    await pool.end()
    proxy.close()
  },
  CANCEL_CONNECT_TIMEOUT_MS * 2
)
