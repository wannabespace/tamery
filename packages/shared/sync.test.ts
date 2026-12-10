import { Database } from 'bun:sqlite'
import { expect, test } from 'bun:test'

import { Deferred, Effect, Exit, Stream } from 'effect'

import { Unauthorized } from './errors/http'
import { deleteCollectionRows, syncLoop } from './sync'

const open = () => {
  const database = new Database(':memory:')
  return {
    count: (table: string) =>
      (
        database.query(`SELECT count(*) AS rows FROM "${table}"`).get() as {
          rows: number
        }
      ).rows,
    database,
    wipe: () =>
      deleteCollectionRows({
        all: (sql) =>
          Promise.resolve(database.query(sql).all() as { name: string }[]),
        run: (sql) => Promise.resolve(database.run(sql)),
      }),
  }
}

test('only registered collection tables are emptied, bookkeeping stays', async () => {
  const { count, database, wipe } = open()
  database.run(
    'CREATE TABLE collection_registry (collection_id TEXT, table_name TEXT, tombstone_table_name TEXT)'
  )
  database.run(
    "INSERT INTO collection_registry VALUES ('rows', 'c_rows', 't_rows'), ('gone', 'c_gone', 't_gone')"
  )
  for (const table of ['c_rows', 't_rows', 'cache_generation']) {
    database.run(`CREATE TABLE ${table} (key TEXT)`)
    database.run(`INSERT INTO ${table} VALUES ('x')`)
  }
  await wipe()
  expect(count('c_rows')).toBe(0)
  expect(count('t_rows')).toBe(0)
  expect(count('cache_generation')).toBe(1)
  expect(count('collection_registry')).toBe(2)
})

test('a database no collection has touched is left alone', async () => {
  const { database, wipe } = open()
  database.run('CREATE TABLE other (key TEXT)')
  await wipe()
  expect(database.query('SELECT name FROM sqlite_master').all()).toEqual([
    { name: 'other' },
  ])
})

interface Row {
  id: string
  updatedAt: Date
}

const loop = (options: Partial<Parameters<typeof syncLoop<Row, never>>[0]>) => {
  const firstSync = Deferred.makeUnsafe<undefined>()
  const calls = { reported: 0, unauthorized: 0 }
  const run = syncLoop<Row, never>({
    collection: {
      _state: { syncedData: new Map() },
      toArrayWhenReady: () => Promise.resolve([]),
    },
    events: Stream.never,
    firstSync,
    getKey: (item) => item.id,
    isOnline: () => true,
    onUnauthorized: () => {
      calls.unauthorized += 1
    },
    report: () => {
      calls.reported += 1
    },
    sync: () => Effect.succeed([]),
    waitOnline: Effect.never,
    writeItems: () => null,
    ...options,
  })
  return { calls, firstSync, run }
}

test('offline, the first sync counts as done and the loop waits for the network', async () => {
  const { firstSync, run } = loop({ isOnline: () => false })
  const fiber = Effect.runFork(run)
  await Effect.runPromise(Deferred.await(firstSync))
  expect(fiber.pollUnsafe()).toBeUndefined()
  fiber.interruptUnsafe()
})

test('Unauthorized ends the loop without retrying or reporting it', async () => {
  const { calls, run } = loop({
    sync: () => Effect.fail(new Unauthorized()),
  })
  const exit = await Effect.runPromiseExit(run)
  expect(Exit.isFailure(exit)).toBe(true)
  expect(calls).toEqual({ reported: 0, unauthorized: 1 })
})
