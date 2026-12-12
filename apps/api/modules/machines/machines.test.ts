import { beforeEach, expect, test } from 'bun:test'

import type { MachineId } from '@tamery/shared/machine'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db } = await import('@tamery/db')
const { machines: machinesTable, users } = await import('@tamery/db/schema')
const { Machines } = await import('./machines')
const { Db } = await import('~/platform/db')
const machines = await ManagedRuntime.make(
  Machines.layer.pipe(Layer.provide(Db.layer))
).runPromise(Machines)
const run = Effect.runPromise

const createUser = async () => {
  const id = SecureRandom.uuidV7Unsafe()
  const email = `${id}@tamery.test`
  await db
    .insert(users)
    .values({ email, id, name: email, normalizedEmail: email })
  return id
}

let owner = ''
let other = ''
const machineId = SecureRandom.uuidV7Unsafe() as MachineId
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

test('only the address on the machine’s own computer is kept', async () => {
  const row = await run(
    machines.register(owner, {
      ...machine('Mine'),
      urls: ['https://mac.example.com', 'http://127.0.0.1:26380'],
    })
  )

  expect(row?.urls).toEqual(['http://127.0.0.1:26380'])
})

test('only the owner removes a machine', async () => {
  await run(machines.remove(other, machineId))
  expect(await run(machines.canRunOn(owner, machineId))).toBe(true)

  await run(machines.remove(owner, machineId))
  expect(await run(machines.canRunOn(owner, machineId))).toBe(false)
})
