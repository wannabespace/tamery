import { expect, test } from 'bun:test'

import { eq, sql } from 'drizzle-orm'
import { EffectDrizzleQueryError } from 'drizzle-orm/effect-core'
import { Cause, Effect, Exit, Fiber, Latch } from 'effect'

import { databaseError, isLockTimeout } from './errors'
import { connect, newUser, posts, samples, users } from './test-database'

const { db, promiseDb } = connect()

test('builders run as Effects: insert, select, update, delete with returning', async () => {
  const user = newUser()
  const result = await Effect.runPromise(
    Effect.gen(function* crud() {
      const inserted = yield* db.insert(users).values(user).returning()
      const selected = yield* db
        .select()
        .from(users)
        .where(eq(users.id, user.id))
      const updated = yield* db
        .update(users)
        .set({ email: `renamed-${user.email}` })
        .where(eq(users.id, user.id))
        .returning({ email: users.email })
      const deleted = yield* db
        .delete(users)
        .where(eq(users.id, user.id))
        .returning({ id: users.id })
      const left = yield* db.$count(users, eq(users.id, user.id))
      return { deleted, inserted, left, selected, updated }
    })
  )

  expect(result).toEqual({
    deleted: [{ id: user.id }],
    inserted: [user],
    left: 0,
    selected: [user],
    updated: [{ email: `renamed-${user.email}` }],
  })
})

test('relational queries and every codec decode like the node-postgres driver', async () => {
  const user = newUser()
  const post = {
    authorId: user.id,
    createdAt: new Date('2026-11-30T12:34:56.789Z'),
    id: crypto.randomUUID(),
    kind: 'draft' as const,
    meta: { tags: ['x', 'y'] },
    score: 12.5,
    title: 'first',
    views: 42,
  }
  const sample = {
    amount: '12345678901234567890.0123',
    at: new Date('2026-11-30T12:34:56.789Z'),
    atZone: new Date('2026-11-30T12:34:56.789Z'),
    big: 9_007_199_254_740_993n,
    body: { nested: [1, 2] },
    day: '2026-11-30',
    flag: true,
    id: crypto.randomUUID(),
    period: '1 day 02:03:04',
    tags: ['a', 'b,c', 'd"e'],
  }
  await promiseDb.insert(users).values(user)
  await promiseDb.insert(posts).values(post)
  await promiseDb.insert(samples).values(sample)
  const read = {
    raw: sql`select * from samples where id = ${sample.id}`,
    relational: { where: { id: user.id }, with: { posts: true } },
    sample: eq(samples.id, sample.id),
  } as const

  const effect = await Effect.runPromise(
    Effect.all({
      raw: db.execute(read.raw),
      relational: db.query.users.findFirst(read.relational),
      sample: db.select().from(samples).where(read.sample),
    })
  )
  const promised = {
    raw: await promiseDb.execute(read.raw),
    relational: await promiseDb.query.users.findFirst(read.relational),
    sample: await promiseDb.select().from(samples).where(read.sample),
  }

  expect(effect.relational).toEqual({ ...user, posts: [post] })
  expect(effect.sample).toEqual([sample])
  expect(effect.relational).toEqual(promised.relational)
  expect(effect.sample).toEqual(promised.sample)
  expect(effect.raw).toEqual(promised.raw)
})

test('every query path dies with the database error in its cause', async () => {
  const fail = sql`1/0 = 1`
  const exits = await Promise.all(
    [
      db.select().from(users).where(fail),
      db.insert(users).values({ email: 'x', id: 'not-a-uuid' }),
      db.update(users).set({ email: 'x' }).where(fail),
      db.delete(users).where(fail),
      db.query.users.findFirst({ where: { RAW: fail } }),
      db.$count(users, fail),
      db.execute(sql`select 1/0`),
      db.transaction(() => db.execute(sql`select 1/0`)),
    ].map((query) => Effect.runPromiseExit(query as Effect.Effect<unknown>))
  )

  for (const exit of exits) {
    expect(Exit.isFailure(exit) && Cause.hasFails(exit.cause)).toBe(false)
    const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : null
    expect(defect).toBeInstanceOf(EffectDrizzleQueryError)
    expect(databaseError(defect)?.code).toMatch(/^22/u)
  }
})

test('a unique violation reads its code and constraint', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const exit = await Effect.runPromiseExit(
    db.insert(users).values({ ...user, id: crypto.randomUUID() })
  )

  const defect = Exit.isFailure(exit) ? Cause.squash(exit.cause) : null
  expect(databaseError(defect)).toMatchObject({
    code: '23505',
    constraint: 'users_email_key',
  })
  expect(isLockTimeout(defect)).toBe(false)
})

test('a lock not available is a lock timeout', async () => {
  const user = newUser()
  await promiseDb.insert(users).values(user)
  const lock = db.select().from(users).where(eq(users.id, user.id))
  const exit = await Effect.runPromiseExit(
    Effect.gen(function* contend() {
      const locked = yield* Latch.make()
      const holder = yield* db
        .transaction(() =>
          lock
            .for('update')
            .pipe(Effect.andThen(locked.open), Effect.andThen(Effect.never))
        )
        .pipe(Effect.forkChild)
      yield* locked.await
      return yield* db
        .transaction(() => lock.for('update', { noWait: true }))
        .pipe(Effect.ensuring(Fiber.interrupt(holder)))
    })
  )

  expect(Exit.isFailure(exit) && isLockTimeout(Cause.squash(exit.cause))).toBe(
    true
  )
})
