import { beforeEach, expect, mock, test } from 'bun:test'

import { challenge } from '@tamery/shared/auth/challenge'
import type { MachineId } from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import {
  createCollection,
  localOnlyCollectionOptions,
} from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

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
const attest = mock((_input: { nonce: string; origin: string }) =>
  Promise.resolve(null)
)
const verify = mock((_input: object) => Promise.resolve(true))
const LINK_KEY = 'BwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwc='
const getLink = mock((_input: object) =>
  Promise.resolve<{ publicKey: string } | null>({ publicKey: LINK_KEY })
)
mock.module('~/core/api/rpc', () => ({
  rpc: {
    AttestMachine: { call: attest },
    GetMachineLink: { call: getLink },
    VerifyMachineAttestation: { call: verify },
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
let codeMatches = true
const confirmCode = mock((_question: { code: string; name: string }) =>
  Promise.resolve(codeMatches)
)
mock.module('./pairing-codes', () => ({
  machinePairingCodes: { confirm: confirmCode },
}))
const addresses: MachineAddress[] = []
const pairInputs: { browserNonce: string; codeNonce?: string }[] = []
const unpaired: (string | null)[] = []
const MACHINE_NONCE = 'c'.repeat(64)
let directAnswers = true
let answeringId = '0190a1b2-0000-7000-8000-000000000001'
const offers: string[] = []
mock.module('./client', () => ({
  runMachineAgent: () => Stream.empty,
  machineCalls: (address: MachineAddress) => {
    addresses.push(address)
    return {
      GreetMachine: () =>
        directAnswers
          ? Effect.succeed({ id: pairing.machineId })
          : Effect.fail(new Error('unreachable')),
      OfferPairing: ({ commitment }: { commitment: string }) => {
        offers.push(commitment)
        return Effect.succeed({ machineNonce: MACHINE_NONCE })
      },
      PairBrowser: (input: { browserNonce: string; codeNonce?: string }) => {
        pairInputs.push(input)
        return Effect.succeed({
          browserId: 'browser-b',
          info: { id: answeringId, name: 'db-box' },
          secret: 'secret-b',
        })
      },
      UnpairBrowser: () =>
        Effect.sync(() => {
          unpaired.push(address.secret)
        }),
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
  attest.mockClear()
  getLink.mockClear()
  directAnswers = true
  answeringId = pairing.machineId
  offers.length = 0
  pairInputs.length = 0
  unpaired.length = 0
  codeMatches = true
  confirmCode.mockClear()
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

const pair = () => {
  const codes: string[] = []
  return runPaired(
    machine.pair({
      machineId,
      onCode: (code) => codes.push(code),
      urls: ['https://mac.example.com'],
    })
  ).then((paired) => ({ codes, paired }))
}

test('a machine that answers at its own address pairs there, never over the link', async () => {
  const { codes, paired } = await pair()

  expect(getLink).not.toHaveBeenCalled()
  expect(paired).not.toHaveProperty('linkKey')
  expect(paired.url).toBe('https://mac.example.com')
  const [{ nonce }] = attest.mock.calls[0] ?? [{ nonce: '' }]
  expect(codes).toEqual([challenge.getUserCode(nonce)])
  expect(pairInputs[0]).not.toHaveProperty('codeNonce')
  expect(confirmCode).not.toHaveBeenCalled()
})

test('over the link the code comes from a nonce Tamery never sees, after the commitment, and binds the pinned key', async () => {
  directAnswers = false
  const { codes, paired } = await pair()
  const origin = machineLink.origin(machineId)
  const [{ nonce: attested }] = attest.mock.calls[0] ?? [{ nonce: '' }]
  const [{ browserNonce, codeNonce = '' }] = pairInputs as [
    { browserNonce: string; codeNonce?: string },
  ]
  const code = machineLink.pairingCode({
    browserNonce: codeNonce,
    machineId,
    machineKey: LINK_KEY,
    machineNonce: MACHINE_NONCE,
  })

  expect(addresses.at(-1)).toEqual({
    link: { key: LINK_KEY, machineId },
    secret: null,
    url: origin,
  })
  expect(browserNonce).toBe(attested)
  expect(codeNonce).not.toBe(attested)
  expect(offers).toEqual([machineLink.commitment(codeNonce)])
  expect(codes).toEqual([code])
  expect(attest).toHaveBeenCalledWith({ nonce: attested, origin })
  expect(verify).toHaveBeenCalledWith({ nonce: expect.any(String), origin })
  expect(confirmCode).toHaveBeenCalledWith({ code, name: 'db-box' })
  expect(paired).toMatchObject({ linkKey: LINK_KEY, url: origin })
  expect(stored[machineId]).toEqual(paired)
})

test('over the link a machine’s success is never kept unless the user saw it show the code', async () => {
  directAnswers = false
  codeMatches = false
  stored = {}

  await expect(pair()).rejects.toThrow('did not show this code')
  expect(stored).toEqual({})
  expect(unpaired).toEqual(['secret-b'])
})

test('a failed link lookup fails the pairing instead of passing as no link', async () => {
  directAnswers = false
  getLink.mockRejectedValueOnce(new Error('api down'))

  await expect(pair()).rejects.toThrow('could not look up')
})

test('another machine answering over the link is never paired', async () => {
  directAnswers = false
  answeringId = '0190a1b2-0000-7000-8000-000000000009'
  stored = {}

  await expect(pair()).rejects.toThrow('Another machine answered')
  expect(stored).toEqual({})
})
