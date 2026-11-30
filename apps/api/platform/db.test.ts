import { afterAll, beforeAll, expect, test } from 'bun:test'
import process from 'node:process'

import { PgClient } from '@effect/sql-pg'
import { eq, sql } from 'drizzle-orm'
import { EffectDrizzleQueryError } from 'drizzle-orm/effect-core'
import {
  Cause,
  Effect,
  Exit,
  Fiber,
  Layer,
  ManagedRuntime,
  Redacted,
  Schedule,
} from 'effect'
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

afterAll(() => runtime.dispose())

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

test('every query path fails as a defect', async () => {
  const fail = sql`1/0 = 1`
  const exits = await Promise.all(
    [
      db.select().from(users).where(fail),
      db.insert(users).values({ email: 'x', id: 'not-a-uuid', name: 'x' }),
      db.update(users).set({ name: 'x' }).where(fail),
      db.delete(users).where(fail),
      db.query.users.findFirst({ where: { RAW: fail } }),
      db.$count(users, fail),
      db.execute(sql`select 1/0`),
      db.transaction(() => db.execute(sql`select 1/0`)),
    ].map((query) => runtime.runPromiseExit(query as Effect.Effect<unknown>))
  )

  for (const exit of exits) {
    expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
    expect(Exit.isFailure(exit) && Cause.hasFails(exit.cause)).toBe(false)
  }
})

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

test('a nested transaction is a savepoint: a recovered inner failure undoes only its own writes', async () => {
  const outer = newUser()
  const inner = newUser()
  await runtime.runPromise(
    db.transaction(() =>
      Effect.gen(function* recoverInner() {
        yield* db.insert(users).values(outer)
        yield* db
          .transaction(() =>
            Effect.andThen(db.insert(users).values(inner), Effect.fail('inner'))
          )
          .pipe(Effect.ignore)
      })
    )
  )

  expect(await stored(outer.id)).toBe(1)
  expect(await stored(inner.id)).toBe(0)
})

test('an inner failure left unhandled rolls the whole transaction back', async () => {
  const outer = newUser()
  const inner = newUser()
  const exit = await runtime.runPromiseExit(
    db.transaction(() =>
      Effect.andThen(
        db.insert(users).values(outer),
        db.transaction(() =>
          Effect.andThen(db.insert(users).values(inner), Effect.fail('inner'))
        )
      )
    )
  )

  expect(Exit.isFailure(exit) && Cause.hasFails(exit.cause)).toBe(true)
  expect(await stored(outer.id)).toBe(0)
  expect(await stored(inner.id)).toBe(0)
})

test('an interrupted transaction cancels its query, rolls back and frees its connection', async () => {
  const user = newUser()
  const sleep = 'select pg_sleep(9.876)'
  const single = ManagedRuntime.make(
    Db.fromPgClient.pipe(
      Layer.provide(
        PgClient.layer({ maxConnections: 1, url: Redacted.make(DATABASE_URL) })
      )
    )
  )
  const singleDb = await single.runPromise(Db)
  const sleeping = Effect.promise(() =>
    promiseDb.$count(
      sql`pg_stat_activity`,
      sql`state = 'active' and query = ${sleep}`
    )
  )
  const after = await single
    .runPromise(
      Effect.gen(function* interruptMidStatement() {
        const fiber = yield* singleDb
          .transaction(() =>
            Effect.andThen(
              singleDb.insert(users).values(user),
              singleDb.execute(sql.raw(sleep))
            )
          )
          .pipe(Effect.forkChild)
        yield* sleeping.pipe(
          Effect.repeat({
            schedule: Schedule.spaced('20 millis'),
            until: (count) => count === 1,
          })
        )
        yield* Fiber.interrupt(fiber)
        const count = yield* singleDb
          .$count(users, eq(users.id, user.id))
          .pipe(Effect.timeout('2 seconds'))
        return { count, sleeping: yield* sleeping }
      })
    )
    .finally(() => single.dispose())

  expect(after).toEqual({ count: 0, sleeping: 0 })
  expect(await stored(user.id)).toBe(0)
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
      const holder = yield* db
        .transaction(() => Effect.andThen(lock, Effect.never))
        .pipe(Effect.forkChild)
      yield* Effect.sleep('200 millis')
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

test('a unique violation dies with the SqlError reason and constraint', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const exit = await runtime.runPromiseExit(
    db.insert(users).values({ ...user, id: v7() })
  )

  const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
  expect(defect).toBeInstanceOf(EffectDrizzleQueryError)
  const { cause } = defect as EffectDrizzleQueryError
  expect(Cause.isCause(cause) && Cause.squash(cause)).toMatchObject({
    reason: { _tag: 'UniqueViolation', constraint: 'users_email_unique' },
  })
})
