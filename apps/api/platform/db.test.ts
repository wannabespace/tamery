import { expect, test } from 'bun:test'

import { eq, sql } from 'drizzle-orm'
import { Cause, Effect, Exit, Fiber, Latch, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db: promiseDb } = await import('@tamery/db')
const { users } = await import('@tamery/db/schema')
const { underLock } = await import('~/modules/billing/lock')
const { Db } = await import('./db')
const runtime = ManagedRuntime.make(Db.layer)
const db = await runtime.runPromise(Db)

const newUser = () => {
  const id = SecureRandom.uuidV7Unsafe()
  const email = `${id}@tamery.test`
  return { email, id, name: email, normalizedEmail: email }
}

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

// WARN(race): Last in the file: it ends the pool every test above uses.
test('disposing the runtime ends the shared pool', async () => {
  await runtime.dispose()

  expect([promiseDb.$client.ending, promiseDb.$client.totalCount]).toEqual([
    true,
    0,
  ])
})
