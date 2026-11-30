import { beforeAll, expect, test } from 'bun:test'
import process from 'node:process'

import { eq, sql } from 'drizzle-orm'
import { DrizzleQueryError } from 'drizzle-orm/errors'
import { Cause, Effect, Exit, Fiber, Latch, ManagedRuntime } from 'effect'
import { Client } from 'pg'
import { v7 } from 'uuid'

import type { Query } from './db'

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

test('every query path fails as a defect', async () => {
  const fail = sql`1/0 = 1`
  const exits = await Promise.all(
    [
      db.use((query) => query.select().from(users).where(fail)),
      db.use((query) =>
        query.insert(users).values({ email: 'x', id: 'not-a-uuid', name: 'x' })
      ),
      db.use((query) => query.execute(sql`select 1/0`)),
      db.transaction(db.use((query) => query.execute(sql`select 1/0`))),
    ].map((query) => runtime.runPromiseExit(query as Effect.Effect<unknown>))
  )

  for (const exit of exits) {
    expect(Exit.isFailure(exit) && Cause.hasDies(exit.cause)).toBe(true)
    expect(Exit.isFailure(exit) && Cause.hasFails(exit.cause)).toBe(false)
  }
})

test('the pool bounds every statement', async () => {
  const rows = await runtime.runPromise(
    db.use((query) =>
      query.execute<{ statement_timeout: string }>(sql`show statement_timeout`)
    )
  )

  expect(rows.rows).toEqual([{ statement_timeout: '30s' }])
})

test('a query outside the transaction handle joins it and stays invisible until commit', async () => {
  const user = newUser()
  const seen = await runtime.runPromise(
    db.transaction(
      Effect.gen(function* insertUnseen() {
        yield* db.use((query) => query.insert(users).values(user))
        const inside = yield* db.use((query) =>
          query.$count(users, eq(users.id, user.id))
        )
        const outside = yield* Effect.promise(() => stored(user.id))
        return { inside, outside }
      })
    )
  )

  expect(seen).toEqual({ inside: 1, outside: 0 })
  expect(await stored(user.id)).toBe(1)
})

test('a typed failure rolls the whole transaction back and stays typed', async () => {
  const outer = newUser()
  const inner = newUser()
  const exit = await runtime.runPromiseExit(
    db.transaction(
      Effect.andThen(
        db.use((query) => query.insert(users).values(outer)),
        db.transaction(
          Effect.andThen(
            db.use((query) => query.insert(users).values(inner)),
            Effect.fail('inner' as const)
          )
        )
      )
    )
  )

  expect(exit).toEqual(Exit.fail('inner'))
  expect(await stored(outer.id)).toBe(0)
  expect(await stored(inner.id)).toBe(0)
})

test('a nested transaction joins the outer one, so a caught failure keeps its writes', async () => {
  const outer = newUser()
  const inner = newUser()
  const backend = db
    .use((query) =>
      query.execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
    )
    .pipe(Effect.map(({ rows }) => rows[0]?.pid))
  const { innerExit, outerPid } = await runtime.runPromise(
    db.transaction(
      Effect.gen(function* insertBoth() {
        yield* db.use((query) => query.insert(users).values(outer))
        const caught = yield* Effect.exit(
          db.transaction(
            Effect.andThen(
              db.use((query) => query.insert(users).values(inner)),
              Effect.flip(backend)
            )
          )
        )
        return { innerExit: caught, outerPid: yield* backend }
      })
    )
  )

  expect(innerExit).toEqual(Exit.fail(outerPid))
  expect(await stored(outer.id)).toBe(1)
  expect(await stored(inner.id)).toBe(1)
})

test('an interrupted caller rolls the transaction back and frees its connection before it returns', async () => {
  const user = newUser()
  const exit = await runtime.runPromise(
    Effect.gen(function* interruptMidTransaction() {
      const started = yield* Latch.make()
      const fiber = yield* db
        .transaction(
          Effect.andThen(
            db.use((query) => query.insert(users).values(user)),
            Effect.andThen(Latch.open(started), Effect.never)
          )
        )
        .pipe(Effect.forkChild)
      yield* Latch.await(started)
      yield* Fiber.interrupt(fiber)
      return yield* Fiber.await(fiber)
    })
  )
  const { idleCount, totalCount } = promiseDb.$client

  expect(Exit.hasInterrupts(exit)).toBe(true)
  expect(idleCount).toBe(totalCount)
  expect(await stored(user.id)).toBe(0)
})

test('underLock commits even when its caller is interrupted', async () => {
  const user = newUser()
  await runtime.runPromise(
    Effect.gen(function* interruptUnderLock() {
      const started = yield* Latch.make()
      const release = yield* Latch.make()
      const fiber = yield* underLock(
        db,
        Effect.andThen(
          db.use((query) => query.insert(users).values(user)),
          Effect.andThen(Latch.open(started), Latch.await(release))
        )
      ).pipe(Effect.forkChild)
      yield* Latch.await(started)
      const interrupting = yield* Fiber.interrupt(fiber).pipe(
        Effect.forkChild({ startImmediately: true })
      )
      yield* Latch.open(release)
      yield* Fiber.join(interrupting)
    })
  )

  expect(await stored(user.id)).toBe(1)
})

test('a lock held past the lock timeout fails underLock with LockTimedOut', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const lock = (query: Query) =>
    query.select().from(users).where(eq(users.id, user.id)).for('update')
  const { promise: isLocked, resolve: locked } = Promise.withResolvers<null>()
  const holder = promiseDb.transaction(async (tx) => {
    await lock(tx)
    locked(null)
    await tx.execute(sql`select pg_sleep(1)`)
  })
  await isLocked
  const exit = await runtime.runPromiseExit(
    underLock(
      db,
      Effect.andThen(
        db.use((query) => query.execute(sql`SET LOCAL lock_timeout = '100ms'`)),
        db.use(lock)
      )
    )
  )
  await holder

  expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
    _tag: 'LockTimedOut',
  })
})

test('a unique violation dies with the pg code and constraint', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const exit = await runtime.runPromiseExit(
    db.use((query) => query.insert(users).values({ ...user, id: v7() }))
  )

  const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : undefined
  expect(defect).toBeInstanceOf(DrizzleQueryError)
  expect((defect as DrizzleQueryError).cause).toMatchObject({
    code: '23505',
    constraint: 'users_email_unique',
  })
})
