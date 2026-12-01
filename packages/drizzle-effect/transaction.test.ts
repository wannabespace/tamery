import { expect, test } from 'bun:test'

import { eq, sql } from 'drizzle-orm'
import { Cause, Effect, Exit, Fiber, Latch } from 'effect'
import type { QueryConfig } from 'pg'

import {
  admin,
  connect,
  countStatements,
  holdLock,
  newUser,
  stored,
  users,
} from './test-database'

const { clientErrors, db, pool } = connect()
const statements = countStatements(pool)

const pidOf = (database: ReturnType<typeof connect>['db']) =>
  database
    .execute<{ pid: number }>(sql`select pg_backend_pid() as pid`)
    .pipe(Effect.map(({ rows }) => rows[0]?.pid))
const backendPid = pidOf(db)
const applicationName = (database: ReturnType<typeof connect>['db']) =>
  database
    .execute<{ name: string }>(
      sql`select current_setting('application_name') as name`
    )
    .pipe(Effect.map(({ rows }) => rows[0]?.name))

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
  expect(pool.totalCount).toBeGreaterThan(0)
  expect(pool.idleCount).toBe(pool.totalCount)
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

test('a connection lost mid-transaction and its failed ROLLBACK are reported, and it is destroyed', async () => {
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
  expect(lost.clientErrors.map(({ message }) => message)).toEqual([
    'terminating connection due to administrator command',
    'Client has encountered a connection error and is not queryable',
  ])
  expect(lost.pool.totalCount).toBe(0)
  expect(await stored(user.id)).toBe(0)
  await lost.pool.end()
})

test('three nested levels each roll back to their own savepoint', async () => {
  const [a, b, c, d] = [newUser(), newUser(), newUser(), newUser()]
  await Effect.runPromise(
    db.transaction(() =>
      Effect.gen(function* threeLevels() {
        yield* db.insert(users).values(a)
        yield* db
          .transaction(() =>
            Effect.gen(function* middle() {
              yield* db.insert(users).values(b)
              yield* db
                .transaction(() =>
                  Effect.andThen(db.insert(users).values(c), Effect.fail('c'))
                )
                .pipe(Effect.flip)
              return yield* Effect.fail('b')
            })
          )
          .pipe(Effect.flip)
        yield* db.insert(users).values(d)
      })
    )
  )

  expect(await Promise.all([a, b, c, d].map(({ id }) => stored(id)))).toEqual([
    1, 0, 0, 1,
  ])
  expect(pool.idleCount).toBe(pool.totalCount)
})

test('a nested body that swallowed a failure rolls back to its savepoint and the outer one goes on', async () => {
  const [outer, inner, after] = [newUser(), newUser(), newUser()]
  await Effect.runPromise(
    db.transaction(() =>
      Effect.gen(function* recoverRelease() {
        yield* db.insert(users).values(outer)
        yield* db
          .transaction(() =>
            Effect.andThen(
              db.insert(users).values(inner),
              db.execute(sql`select 1/0`).pipe(Effect.ignoreCause)
            )
          )
          .pipe(Effect.exit)
        yield* db.insert(users).values(after)
      })
    )
  )

  expect(
    await Promise.all([outer, inner, after].map(({ id }) => stored(id)))
  ).toEqual([1, 0, 1])
})

test('a nested transaction interrupted mid-statement rolls back alone', async () => {
  await using lock = await holdLock()
  const [outer, inner] = [newUser(), newUser()]
  await Effect.runPromise(
    db.transaction(() =>
      Effect.gen(function* interruptNested() {
        yield* db.insert(users).values(outer)
        yield* Effect.raceFirst(
          db.transaction(() =>
            Effect.andThen(
              db.insert(users).values(inner),
              db.execute(sql`select pg_advisory_xact_lock(${lock.key})`)
            )
          ),
          Effect.promise(lock.untilWaited)
        )
      })
    )
  )

  expect(await stored(outer.id)).toBe(1)
  expect(await stored(inner.id)).toBe(0)
  expect(clientErrors).toEqual([])
  expect(pool.idleCount).toBe(pool.totalCount)
})

test('a failed ROLLBACK keeps the body failure, is reported, and its connection is destroyed', async () => {
  await using database = connect({ max: 1 })
  const refused = new Error('ROLLBACK refused')
  database.pool.on('connect', (client) => {
    const query = client.query.bind(client)
    Object.assign(client, {
      query: (config: QueryConfig | string, values?: unknown[]) =>
        config === 'ROLLBACK' ? Promise.reject(refused) : query(config, values),
    })
  })
  const user = newUser()
  const outcome = await Effect.runPromise(
    Effect.gen(function* refuseRollback() {
      const inside = yield* database.db
        .transaction(() =>
          Effect.andThen(
            database.db.insert(users).values(user),
            Effect.andThen(pidOf(database.db), Effect.fail)
          )
        )
        .pipe(Effect.flip)
      return { inside, next: yield* pidOf(database.db) }
    })
  )

  expect(outcome.next).not.toBe(outcome.inside)
  expect(database.clientErrors).toEqual([refused])
  expect(await stored(user.id)).toBe(0)
})

test('a fiber that outlives its transaction dies instead of reaching the next borrower', async () => {
  await using database = connect({ max: 1 })
  const { db: single } = database
  const late = (escape: Latch.Latch) =>
    Effect.forkChild(Effect.andThen(escape.await, pidOf(single)))
  const exits = await Effect.runPromise(
    Effect.gen(function* outliveLevels() {
      const rootEscape = yield* Latch.make()
      const fromRoot = yield* single.transaction(() => late(rootEscape))
      const fromSavepoint = yield* single.transaction(() =>
        Effect.gen(function* savepointChild() {
          const savepointEscape = yield* Latch.make()
          const child = yield* single.transaction(() => late(savepointEscape))
          yield* savepointEscape.open
          return yield* Fiber.await(child)
        })
      )
      const root = yield* single.transaction(() =>
        Effect.andThen(rootEscape.open, Fiber.await(fromRoot))
      )
      return [root, fromSavepoint]
    })
  )

  for (const exit of exits) {
    expect(Exit.isFailure(exit) && Cause.squash(exit.cause)).toMatchObject({
      message: 'The transaction already ended',
    })
  }
})

test('a transaction ends only after a nested one its fiber left running', async () => {
  await using lock = await holdLock()
  const [first, second] = [newUser(), newUser()]
  const nested = await Effect.runPromise(
    Effect.gen(function* leaveNestedRunning() {
      const fiber = yield* db.transaction(() =>
        Effect.gen(function* forkNested() {
          const child = yield* Effect.forkChild(
            db.transaction(() =>
              Effect.all([
                db.insert(users).values(first),
                db.execute(sql`select pg_advisory_xact_lock(${lock.key})`),
                db.insert(users).values(second),
              ])
            )
          )
          yield* Effect.promise(lock.untilWaited)
          yield* Effect.forkDetach(Effect.promise(lock.release))
          return child
        })
      )
      return yield* Fiber.await(fiber)
    })
  )

  expect(Exit.isSuccess(nested)).toBe(true)
  expect([await stored(first.id), await stored(second.id)]).toEqual([1, 1])
})

test('each database keeps its own transaction', async () => {
  await using first = connect({ application_name: 'first' })
  await using second = connect({ application_name: 'second' })
  const seen = await Effect.runPromise(
    first.db.transaction(() =>
      Effect.all({
        nestedPids: Effect.all([
          pidOf(first.db),
          first.db.transaction(() => pidOf(first.db)),
        ]),
        other: applicationName(second.db),
        otherNested: second.db.transaction(() => applicationName(second.db)),
        own: applicationName(first.db),
      })
    )
  )

  expect(seen.own).toBe('first')
  expect(seen.other).toBe('second')
  expect(seen.otherNested).toBe('second')
  expect(seen.nestedPids[0]).toBe(seen.nestedPids[1])
})

test('a borrowed connection carries no leftover listeners', async () => {
  await using database = connect({ max: 1 })
  const clients: { listenerCount: (event: string) => number }[] = []
  database.pool.on('connect', (client) => clients.push(client))
  await Effect.runPromise(pidOf(database.db))
  const before = clients[0]?.listenerCount('error')
  await Effect.runPromise(
    Effect.all([pidOf(database.db), pidOf(database.db), pidOf(database.db)])
  )

  expect(clients).toHaveLength(1)
  expect(clients[0]?.listenerCount('error')).toBe(before)
})
