import { beforeAll, expect, test } from 'bun:test'
import process from 'node:process'

import { eq, sql } from 'drizzle-orm'
import { Cause, Effect, Exit, Fiber, Latch, ManagedRuntime } from 'effect'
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
const { underLock } = await import('~/modules/billing/lock')
const { Db } = await import('./db')
const runtime = ManagedRuntime.make(Db.layer)
const db = await runtime.runPromise(Db)

beforeAll(async () => {
  await migrate(promiseDb, {
    migrationsFolder: new URL(
      '../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

const newUser = () => {
  const id = v7()
  const email = `${id}@tamery.test`
  return { email, id, name: email, normalizedEmail: email }
}

const stored = async (id: string) => {
  const rows = await promiseDb.select().from(users).where(eq(users.id, id))
  return rows.length
}

test('a query outside the transaction handle joins it and stays invisible until commit', async () => {
  const user = newUser()
  const seen = await runtime.runPromise(
    db.transaction(() =>
      Effect.gen(function* insertUnseen() {
        yield* db.insert(users).values(user)
        const inside = yield* db.$count(users, eq(users.id, user.id))
        const outside = yield* Effect.promise(() => stored(user.id))
        return { inside, outside }
      })
    )
  )

  expect(seen).toEqual({ inside: 1, outside: 0 })
  expect(await stored(user.id)).toBe(1)
})

test('a lock held past the lock timeout fails underLock with LockTimedOut', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const lock = db
    .select()
    .from(users)
    .where(eq(users.id, user.id))
    .for('update')
  const exit = await runtime.runPromiseExit(
    Effect.gen(function* waitForLock() {
      const locked = yield* Latch.make()
      const holder = yield* db
        .transaction(() =>
          lock.pipe(Effect.andThen(locked.open), Effect.andThen(Effect.never))
        )
        .pipe(Effect.forkChild)
      yield* locked.await
      return yield* underLock(
        db,
        Effect.andThen(db.execute(sql`SET LOCAL lock_timeout = '100ms'`), lock)
      ).pipe(Effect.ensuring(Fiber.interrupt(holder)))
    })
  )

  expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
    _tag: 'LockTimedOut',
  })
})
