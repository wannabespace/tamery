import { beforeEach, expect, mock, test } from 'bun:test'

import type { MachineId } from '@tamery/shared/machine'
import { machineLinkOrigin } from '@tamery/shared/machine-link'
import {
  createCollection,
  localOnlyCollectionOptions,
} from '@tanstack/react-db'
import { Effect } from 'effect'

import type { MachineAddress, MachineClients } from './client'

const account = { email: 'a@example.com', id: 'user-a', token: 'token-a' }
const turnOn = mock((_input: object) =>
  Promise.resolve<object>({ status: 'on' })
)

mock.module('~/core/collections', () => ({
  getCollections: () => ({ connectionMachinesCollection: { toArray: [] } }),
  useCollections: () => ({}),
}))
mock.module('~/core/auth/auth', () => ({
  bearerToken: { get: () => account.token },
  getSessionUser: () => Promise.resolve(account),
}))
const attest = mock((_input: object) => Promise.resolve(null))
const identify = mock((_input: object) =>
  Promise.resolve<{ id: string } | null>({ id: account.id })
)
mock.module('~/core/api/rpc', () => ({
  rpc: {
    AttestMachine: { call: attest },
    IdentifyMachineAttestation: { call: identify },
  },
}))
mock.module('~/core/analytics/posthog', () => ({
  posthog: { capture: () => null },
}))
mock.module('~/core/api/query-client', () => ({
  queryClient: { setQueryData: () => null },
}))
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
let stored: Record<string, object> = {}
mock.module('./pairing', () => ({
  clearMachinePairing,
  getMachineRoute: () => null,
  getThisMachineId: () => null,
  machineAsks: {},
  machinePairings: {
    get: () => ({ [pairing.machineId]: pairing }),
    set: (change: (all: object) => Record<string, object>) => {
      stored = change({})
    },
  },
  thisMachineQuery: {},
}))
const addresses: MachineAddress[] = []
mock.module('./client', () => ({
  machineCalls: (address: MachineAddress) => {
    addresses.push(address)
    return {
      GreetMachine: () => Effect.succeed({ id: pairing.machineId }),
      PairBrowser: () =>
        Effect.succeed({
          browserId: 'browser-b',
          info: { id: pairing.machineId, name: 'db-box' },
          secret: 'secret-b',
        }),
      UnpairBrowser: () => Effect.void,
    }
  },
  mapCalls: (client: object) => client,
  parseMachineUrl: (url: string) => url,
  toMachineAddress: () => ({}),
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
const machineId = pairing.machineId as MachineId
// WARN(cast): The mocked `./client` needs no MachineClients.
const runPaired = <A>(effect: Effect.Effect<A, Error, MachineClients>) =>
  Effect.runPromise(effect as Effect.Effect<A, Error>)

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

test('a machine another tab reloads in place stays paired', async () => {
  let reload: (() => void) | undefined
  const machines = createCollection({
    getKey: (item: { id: string }) => item.id,
    sync: {
      sync: ({ begin, truncate, write, commit, markReady }) => {
        reload = () => {
          begin()
          truncate()
          write({ type: 'insert', value: { id: pairing.machineId } })
          commit()
        }
        reload()
        markReady()
      },
    },
  })
  await machines.preload()
  runPromise.mockClear()
  const subscription = unpairRemovedMachines(machines as never)

  reload?.()

  expect(runPromise).not.toHaveBeenCalled()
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

test('pairing over the link attests the link origin and pins the key the code came from', async () => {
  const pairing_ = await runPaired(
    machine.pair({
      browserNonce: 'nonce-a',
      linkKey: 'pinned-key',
      machineId,
      owner: null,
      urls: ['https://mac.example.com'],
    })
  )
  const origin = machineLinkOrigin(machineId)

  expect(addresses.at(-1)).toEqual({
    link: { key: 'pinned-key', machineId },
    secret: null,
    url: origin,
  })
  expect(attest).toHaveBeenCalledWith({ nonce: 'nonce-a', origin })
  expect(identify).toHaveBeenCalledWith({ nonce: expect.any(String), origin })
  expect(pairing_).toMatchObject({ linkKey: 'pinned-key', url: origin })
  expect(stored[machineId]).toEqual(pairing_)
})

test('pairing at an address stores no link key', async () => {
  const pairing_ = await runPaired(
    machine.pair({
      browserNonce: 'nonce-b',
      linkKey: null,
      machineId,
      owner: null,
      urls: ['https://mac.example.com'],
    })
  )

  expect(pairing_).not.toHaveProperty('linkKey')
  expect(pairing_.url).toBe('https://mac.example.com')
})

test('a teammate pairs only over the link, with the computer its owner signed in on', async () => {
  const owner = { id: 'user-owner', name: 'Valerii' }
  await expect(
    runPaired(
      machine.pair({
        browserNonce: 'nonce-c',
        linkKey: null,
        machineId,
        owner,
        urls: [],
      })
    )
  ).rejects.toThrow('Valerii’s computer is offline')
  await expect(
    runPaired(
      machine.pair({
        browserNonce: 'nonce-d',
        linkKey: 'pinned-key',
        machineId,
        owner,
        urls: [],
      })
    )
  ).rejects.toThrow('not signed in to Valerii’s')
  identify.mockResolvedValueOnce({ id: owner.id })
  const pairing_ = await runPaired(
    machine.pair({
      browserNonce: 'nonce-e',
      linkKey: 'pinned-key',
      machineId,
      owner,
      urls: [],
    })
  )
  expect(pairing_).toMatchObject({
    name: 'Valerii’s computer',
    teammateOf: 'Valerii',
  })
})
