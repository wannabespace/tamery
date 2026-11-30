import { beforeAll, beforeEach, expect, test } from 'bun:test'
import process from 'node:process'

import type { MachineId } from '@tamery/shared/machine'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { Client } from 'pg'
import { v7 } from 'uuid'

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/tamery_test'

Object.assign(process.env, {
  DATABASE_URL,
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  NODE_ENV: 'test',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})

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

const { db } = await import('@tamery/db')
const { machines: machinesTable, users } = await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { Machines } = await import('./machines')
const { Db } = await import('~/platform/db')
const machines = await ManagedRuntime.make(
  Machines.layer.pipe(Layer.provide(Db.layer))
).runPromise(Machines)
const run = Effect.runPromise

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: new URL(
      '../../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

const createUser = async () => {
  const id = v7()
  const email = `${id}@tamery.test`
  await db
    .insert(users)
    .values({ email, id, name: email, normalizedEmail: email })
  return id
}

let owner = ''
let other = ''
const machineId = v7() as MachineId
const machine = (name: string) => ({
  id: machineId,
  name,
  urls: ['http://127.0.0.1:26380'],
})

beforeEach(async () => {
  await db.execute('TRUNCATE users CASCADE')
  owner = await createUser()
  other = await createUser()
  await run(machines.register(owner, machine('Mine')))
})

test('a machine registered to another account is neither taken over nor runnable', async () => {
  expect(await run(machines.register(other, machine('Theirs')))).toBeUndefined()

  const [row] = await db.select().from(machinesTable)
  expect(row).toMatchObject({ name: 'Mine', userId: owner })
  expect(await run(machines.canRunOn(owner, machineId))).toBe(true)
  expect(await run(machines.canRunOn(other, machineId))).toBe(false)
})

test('registering again updates the own machine', async () => {
  const row = await run(machines.register(owner, machine('Renamed')))

  expect(row).toMatchObject({ name: 'Renamed', userId: owner })
  expect(row?.updatedAt.getTime()).not.toBe(row?.createdAt.getTime())
})

test('only the owner removes a machine', async () => {
  await run(machines.remove(other, machineId))
  expect(await run(machines.canRunOn(owner, machineId))).toBe(true)

  await run(machines.remove(owner, machineId))
  expect(await run(machines.canRunOn(owner, machineId))).toBe(false)
})
