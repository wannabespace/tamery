import { expect, test } from 'bun:test'
import { Socket } from 'node:net'
import { setTimeout as sleep } from 'node:timers/promises'

import { eq, sql } from 'drizzle-orm'
import { Effect, Fiber, Latch } from 'effect'

import {
  connect,
  holdLock,
  newUser,
  proxy,
  serverUsesTls,
  stored,
  temporaryRole,
  tlsTerminator,
  unixSocket,
  users,
} from './test-database'

const waitForLock = (
  db: ReturnType<typeof connect>['db'],
  lock: Awaited<ReturnType<typeof holdLock>>
) => db.execute(sql`select pg_advisory_xact_lock(${lock.key})`)

test('a cancel needs no connection slot: an interrupted statement is gone before the interruption returns', async () => {
  await using role = await temporaryRole()
  await using database = connect({
    ...role.config,
    connectionString: undefined,
  })
  await using lock = await holdLock()
  const { clientErrors, db, pool } = database
  const user = newUser()
  const fiber = Effect.runFork(
    db.execute(
      sql`insert into users select ${user.id}, ${user.email} from pg_advisory_xact_lock(${lock.key})`
    )
  )
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  await lock.release()
  expect(await stored(user.id)).toBe(0)
  expect(clientErrors).toEqual([])
  expect([pool.totalCount, pool.idleCount]).toEqual([1, 1])
})

test('an interrupted transaction holds no lock once the interruption returns', async () => {
  await using role = await temporaryRole()
  await using database = connect({
    ...role.config,
    connectionString: undefined,
  })
  await using lock = await holdLock()
  const { db, pool } = database
  const user = newUser()
  const fiber = Effect.runFork(
    db.transaction(() =>
      Effect.andThen(db.insert(users).values(user), waitForLock(db, lock))
    )
  )
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await role.locksHeld()).toBe(0)
  await lock.release()
  expect(await stored(user.id)).toBe(0)
  expect([pool.totalCount, pool.idleCount]).toEqual([1, 1])
})

test('an interrupted caller returns only after its transaction rolled back', async () => {
  await using database = connect()
  const { db, pool } = database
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
})

test('a cancel works while the pool is exhausted', async () => {
  await using database = connect({ connectionTimeoutMillis: 1000, max: 1 })
  await using lock = await holdLock()
  const { db } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  expect(await Effect.runPromise(db.$count(users, sql`false`))).toBe(0)
})

test('a statement that finishes before its cancel lands is destroyed at once, never pooled', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    connectionTimeoutMillis: 60_000,
  })
  await using lock = await holdLock()
  const { db, pool } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  network.holdNew()
  const interrupted = Effect.runPromise(Fiber.interrupt(fiber))
  await network.held
  await lock.release()
  await interrupted

  expect(pool.totalCount).toBe(0)
})

test('a cancel that cannot reach the server destroys its connection at once', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    connectionTimeoutMillis: 60_000,
  })
  await using lock = await holdLock()
  const { clientErrors, db, pool } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  network.resetNew()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(clientErrors[0]).toMatchObject({ code: 'ECONNRESET' })
  expect(pool.totalCount).toBe(0)
})

test('a statement that outlives the timeout is cut off, its result unknown', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    connectionTimeoutMillis: 200,
  })
  await using lock = await holdLock()
  const { clientErrors, db, pool } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  network.pauseAll()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(clientErrors.map(({ message }) => message)).toEqual([
    'Connection terminated unexpectedly',
  ])
  expect(pool.totalCount).toBe(0)
  expect(await lock.waiters()).toBe(1)
})

test('a COMMIT that never answers is cut off and dies', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    connectionTimeoutMillis: 200,
  })
  const { db, pool } = database
  const exit = await Effect.runPromiseExit(
    db.transaction(() =>
      Effect.andThen(
        db.insert(users).values(newUser()),
        Effect.sync(network.pauseAll)
      )
    )
  )

  expect(exit._tag).toBe('Failure')
  expect(pool.totalCount).toBe(0)
})

test('a cancel reaches a server on a unix socket', async () => {
  await using socket = await unixSocket()
  await using database = connect(socket.config)
  await using lock = await holdLock()
  const { clientErrors, db, pool } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  expect(clientErrors).toEqual([])
  expect([pool.totalCount, pool.idleCount]).toEqual([1, 1])
})

test("a cancel opens its socket through the pool's stream", async () => {
  let opened = 0
  await using database = connect({
    stream: () => {
      opened += 1
      return new Socket()
    },
  })
  await using lock = await holdLock()
  const { clientErrors, db } = database
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(await lock.waiters()).toBe(0)
  expect(clientErrors).toEqual([])
  expect(opened).toBe(2)
})

test('a cancel still in flight after statement_timeout ended the statement never stops the next one', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    max: 1,
  })
  await using lock = await holdLock()
  const { clientErrors, db, pool } = database
  const run = (query: ReturnType<typeof sql>) =>
    Effect.runPromise(db.execute(query))
  await run(sql`set statement_timeout = 200`)
  const fiber = Effect.runFork(waitForLock(db, lock))
  await lock.untilWaited()
  network.holdNew()
  const interrupted = Effect.runPromise(Fiber.interrupt(fiber))
  await network.held
  await lock.untilFree()
  const landed = sleep(200).then(network.forwardHeld)
  await interrupted
  await run(sql`reset statement_timeout`)
  await run(sql`select pg_sleep(1)`)
  await landed

  expect(clientErrors).toEqual([])
  expect([pool.totalCount, pool.idleCount]).toEqual([1, 1])
})

test('a cancel that never answers after statement_timeout ended the statement is cut off, its connection destroyed', async () => {
  await using network = await proxy()
  await using database = connect({
    connectionString: network.connectionString,
    connectionTimeoutMillis: 300,
  })
  await using lock = await holdLock()
  const { db, pool } = database
  const fiber = Effect.runFork(
    db.transaction(() =>
      Effect.andThen(
        db.execute(sql`set local statement_timeout = 100`),
        waitForLock(db, lock)
      )
    )
  )
  await lock.untilWaited()
  network.holdNew()
  await Effect.runPromise(Fiber.interrupt(fiber))

  expect(pool.totalCount).toBe(0)
})

test.skipIf(serverUsesTls).each(['postgres', 'direct'] as const)(
  'a cancel on a TLS pool negotiates TLS as the pool does (%s), then sends the session key encrypted',
  async (negotiation) => {
    await using network = await tlsTerminator(negotiation)
    await using database = connect({
      connectionString: network.connectionString,
    })
    await using lock = await holdLock()
    const { clientErrors, db, pool } = database
    const keys: Buffer[] = []
    pool.on('connect', (client) => {
      // WARN(cast): @types/pg omits what pg reads from BackendKeyData.
      const { processID, secretKey } = client as typeof client & {
        processID: number
        secretKey: number
      }
      const packet = Buffer.alloc(16)
      packet.writeInt32BE(16, 0)
      packet.writeInt32BE(80_877_102, 4)
      packet.writeInt32BE(processID, 8)
      packet.writeInt32BE(secretKey, 12)
      keys.push(packet)
    })
    const fiber = Effect.runFork(waitForLock(db, lock))
    await lock.untilWaited()
    await Effect.runPromise(Fiber.interrupt(fiber))

    expect(await lock.waiters()).toBe(0)
    expect(clientErrors).toEqual([])
    expect([pool.totalCount, pool.idleCount]).toEqual([1, 1])
    expect(network.firstPackets.slice(1)).toEqual(keys)
  }
)
