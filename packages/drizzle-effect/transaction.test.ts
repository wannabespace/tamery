import { expect, test } from 'bun:test'

import { eq, sql } from 'drizzle-orm'
import { Cause, Effect, Exit, Fiber } from 'effect'

import {
  admin,
  connect,
  countStatements,
  holdLock,
  newUser,
  stored,
  users,
} from './test-database'

const { db, pool } = connect()
const statements = countStatements(pool)
const backendPid = db
  .execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
  .pipe(Effect.map(({ rows }) => rows[0]?.pid))

test('a query on the database joins the transaction and stays invisible until commit', async () => {
  const user = newUser()
  const seen = await Effect.runPromise(
    db.transaction(() =>
      Effect.gen(function* insertUnseen() {
        yield* db.insert(users).values(user)
        return {
          inside: yield* db.$count(users, eq(users.id, user.id)),
          outside: yield* Effect.promise(() => stored(user.id)),
        }
      })
    )
  )

  expect(seen).toEqual({ inside: 1, outside: 0 })
  expect(await stored(user.id)).toBe(1)
})

test('a failed body rolls back', async () => {
  const user = newUser()
  const exit = await Effect.runPromiseExit(
    db.transaction(() =>
      Effect.andThen(db.insert(users).values(user), Effect.fail('body'))
    )
  )

  expect(exit).toEqual(Exit.fail('body'))
  expect(await stored(user.id)).toBe(0)
})

test('a nested transaction is a savepoint on the same connection', async () => {
  const outer = newUser()
  const inner = newUser()
  const pids = await Effect.runPromise(
    db.transaction(() =>
      Effect.gen(function* recoverInner() {
        yield* db.insert(users).values(outer)
        const innerPid = yield* db
          .transaction(() =>
            Effect.andThen(db.insert(users).values(inner), backendPid).pipe(
              Effect.andThen((pid) => Effect.fail(pid))
            )
          )
          .pipe(Effect.flip)
        return { innerPid, outerPid: yield* backendPid }
      })
    )
  )

  expect(pids.innerPid).toBe(pids.outerPid)
  expect(await stored(outer.id)).toBe(1)
  expect(await stored(inner.id)).toBe(0)
})

test('an inner failure left unhandled rolls the whole transaction back', async () => {
  const outer = newUser()
  const inner = newUser()
  const exit = await Effect.runPromiseExit(
    db.transaction(() =>
      Effect.andThen(
        db.insert(users).values(outer),
        db.transaction(() =>
          Effect.andThen(db.insert(users).values(inner), Effect.fail('inner'))
        )
      )
    )
  )

  expect(exit).toEqual(Exit.fail('inner'))
  expect(await stored(outer.id)).toBe(0)
  expect(await stored(inner.id)).toBe(0)
})

test('a COMMIT the database answers with ROLLBACK dies', async () => {
  const user = newUser()
  const exit = await Effect.runPromiseExit(
    db.transaction(() =>
      Effect.andThen(
        db.insert(users).values(user),
        db.execute(sql`select 1/0`).pipe(Effect.ignoreCause)
      )
    )
  )

  expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
    message: 'COMMIT rolled the transaction back',
  })
  expect(await stored(user.id)).toBe(0)
  expect(pool.idleCount).toBe(pool.totalCount)
})

test('concurrent statements in a transaction reach its connection one at a time', async () => {
  const lock = await holdLock()
  const first = newUser()
  const second = newUser()
  const fiber = Effect.runFork(
    db.transaction(() =>
      Effect.all(
        [
          db.execute(sql`select pg_advisory_xact_lock(${lock.key})`),
          db.insert(users).values(first),
          db.transaction(() => db.insert(users).values(second)),
        ],
        { concurrency: 'unbounded' }
      )
    )
  )
  await lock.untilWaited()
  const whileBlocked = statements.running
  await lock.release()
  await Effect.runPromise(Fiber.join(fiber))

  expect(whileBlocked).toBe(1)
  expect(statements.most).toBe(1)
  expect(await stored(first.id)).toBe(1)
  expect(await stored(second.id)).toBe(1)
})

test('a connection lost mid-transaction is reported and destroyed, never pooled', async () => {
  const lost = connect({ max: 1 })
  const user = newUser()
  const exit = await Effect.runPromiseExit(
    lost.db.transaction(() =>
      Effect.gen(function* loseConnection() {
        yield* lost.db.insert(users).values(user)
        const { rows } = yield* lost.db.execute<{ pid: number }>(
          sql`select pg_backend_pid() as pid`
        )
        yield* Effect.promise(() =>
          admin.query('SELECT pg_terminate_backend($1)', [rows[0]?.pid])
        )
        yield* Effect.promise(() => lost.firstClientError)
        return yield* Effect.fail('connection lost')
      })
    )
  )

  expect(exit).toEqual(Exit.fail('connection lost'))
  expect(lost.clientErrors).toHaveLength(1)
  expect(lost.pool.totalCount).toBe(0)
  expect(await stored(user.id)).toBe(0)
  await lost.pool.end()
})
