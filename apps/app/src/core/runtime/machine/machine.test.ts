import { beforeEach, expect, mock, test } from 'bun:test'

import {
  createCollection,
  localOnlyCollectionOptions,
} from '@tanstack/react-db'
import { Effect } from 'effect'

const account = { email: 'a@example.com', id: 'user-a', token: 'token-a' }
const turnOn = mock((_input: object) =>
  Promise.resolve<object>({ status: 'on' })
)

mock.module('~/core/collections', () => ({
  getCollections: () => ({}),
  useCollections: () => ({}),
}))
mock.module('~/core/auth/auth', () => ({
  bearerToken: { get: () => account.token },
  getSessionUser: () => Promise.resolve(account),
}))
mock.module('~/core/api/rpc', () => ({ rpc: {} }))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => null },
}))
mock.module('~/core/api/query-client', () => ({ queryClient: {} }))
const runPromise = mock((effect: Effect.Effect<unknown>) =>
  Effect.runPromise(effect)
)
mock.module('~/core/runtime/runtime', () => ({ runtime: { runPromise } }))
const pairing = {
  browserId: 'browser-a',
  machineId: '0190a1b2-0000-7000-8000-000000000001',
  name: 'db-box',
  secret: 'secret-a',
  url: 'http://127.0.0.1:7466',
}
const clearMachinePairing = mock((_pairing: object) => null)
mock.module('./pairing', () => ({
  clearMachinePairing,
  getMachineRoute: () => null,
  getThisMachineId: () => null,
  machineAsks: {},
  machinePairings: { get: () => ({ [pairing.machineId]: pairing }) },
  thisMachineQuery: {},
}))
mock.module('./status', () => ({
  ensureConnected: () => Effect.succeed(null),
  forget: () => null,
  statusQueryOptions: () => ({}),
  toStatus: () => null,
}))

const setPublicUrl = mock((_input: object) => Promise.resolve<object>({}))

Object.assign(globalThis, {
  window: { electron: { machine: { setPublicUrl, turnOn } } },
})

const { machine, unpairRemovedMachines } = await import('./machine')

beforeEach(() => {
  turnOn.mockClear()
  setPublicUrl.mockClear()
})

test('a machine removed elsewhere is unpaired here, even one loaded before', async () => {
  const machines = createCollection(
    localOnlyCollectionOptions({
      getKey: (item: { id: string }) => item.id,
      initialData: [{ id: pairing.machineId }, { id: 'other' }],
    })
  )
  const subscription = unpairRemovedMachines(machines as never)
  expect(runPromise).not.toHaveBeenCalled()

  machines.delete(pairing.machineId)
  await Promise.all(runPromise.mock.results.map(({ value }) => value))

  expect(runPromise).toHaveBeenCalledTimes(1)
  expect(clearMachinePairing).toHaveBeenCalledWith(pairing)
  subscription.unsubscribe()
})

test('turn on sends the signed-in account', async () => {
  await machine.turnThisComputerOn()

  expect(turnOn).toHaveBeenCalledWith({
    email: account.email,
    id: account.id,
    token: account.token,
  })
})

test('turn on succeeds quietly when the user turned it off while it started', async () => {
  turnOn.mockResolvedValueOnce({ status: 'off', turnedOff: true })

  await expect(machine.turnThisComputerOn()).resolves.toBeUndefined()
})

test('turn on fails when the worker failed after it forked', async () => {
  turnOn.mockResolvedValueOnce({ message: 'Port is busy.', status: 'failed' })

  await expect(machine.turnThisComputerOn()).rejects.toThrow('Port is busy.')
})

test('turn on fails when the worker stopped before it listened', async () => {
  turnOn.mockResolvedValueOnce({ status: 'off' })

  await expect(machine.turnThisComputerOn()).rejects.toThrow('stopped')
})

test('an address saves only from the session that typed it', async () => {
  await expect(
    machine.saveThisComputerAddress({
      draftToken: 'token-before',
      publicUrl: 'https://old.example.com',
    })
  ).rejects.toThrow('signed in again')
  expect(setPublicUrl).not.toHaveBeenCalled()

  await machine.saveThisComputerAddress({
    draftToken: account.token,
    publicUrl: 'https://mac.example.com',
  })
  expect(setPublicUrl).toHaveBeenCalledWith({
    account,
    publicUrl: 'https://mac.example.com',
  })
})
