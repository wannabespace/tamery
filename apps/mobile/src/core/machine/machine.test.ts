import { beforeEach, expect, mock, test } from 'bun:test'

import {
  NeedsSecrets,
  Unconfirmed,
  UnknownHostKey,
} from '@tamery/shared/errors/machine'
import type { MachineId } from '@tamery/shared/machine'
import {
  MACHINE_PROTOCOL,
  machineKey,
  MIN_MACHINE_PROTOCOL,
} from '@tamery/shared/machine'
import { machineLink } from '@tamery/shared/machine-link'
import { Effect, Layer, RcMap, Result } from 'effect'

const kv = new Map<string, string>()
void mock.module('expo-sqlite/kv-store', () => ({
  default: {
    getItemSync: (key: string) => kv.get(key) ?? null,
    setItemSync: (key: string, value: string) => kv.set(key, value),
  },
}))

const captured: [string, unknown][] = []
void mock.module('../analytics/posthog', () => ({
  posthog: {
    capture: (event: string, properties?: unknown) => {
      captured.push([event, properties])
    },
  },
}))

const listed = new Set<string>()

const { ApiClient } = await import('../api/api')
const { MachineQueries } = await import('../engine/remote-calls')
const { Keychain } = await import('../storage/keychain')
const { sessionUser } = await import('../storage/preferences')
const { MachineClients } = await import('./client')
type MachineClient = import('./client').MachineClient
const { MachineFailed } = await import('./errors')
const { machine } = await import('./machine')
const { machinePairings } = await import('./pairings')
const { machineQueriesLayer } = await import('./queries')
const { checkMachine } = await import('./status')

const MACHINE_ID = 'm1' as MachineId
const SECRET = 'secret'
const KEY = machineLink.encodeKey(machineLink.keyPair().publicKey)

const machineSide = {
  failure: null as unknown,
  hello: 'proven' as 'forgot' | 'offline' | 'proven' | 'unproven',
  protocol: MACHINE_PROTOCOL,
  unpaired: [] as (string | null)[],
}

const info = () => ({
  id: MACHINE_ID,
  installer: 'npm' as const,
  latestVersion: null,
  name: 'Work laptop',
  protocol: machineSide.protocol,
})

const toProof = (nonce: string) => {
  if (machineSide.hello === 'forgot') {
    return null
  }
  return machineSide.hello === 'unproven'
    ? 'not-the-proof'
    : machineKey.proof(machineKey.hash(SECRET), nonce)
}

const fakeClient = ({ secret }: { secret: string | null }) => ({
  ExecuteQuery: () => Effect.fail(machineSide.failure),
  GreetMachine: ({ nonce }: { nonce: string }) =>
    machineSide.hello === 'offline'
      ? Effect.fail(new Error('offline'))
      : Effect.succeed({ ...info(), proof: toProof(nonce) }),
  OfferPairing: () => Effect.succeed({ machineNonce: 'b'.repeat(64) }),
  PairBrowser: () =>
    Effect.succeed({ browserId: 'b1', info: info(), secret: SECRET }),
  UnpairBrowser: () =>
    Effect.sync(() => {
      machineSide.unpaired.push(secret)
    }),
})

const items = new Map<string, string>()

const layers = Layer.mergeAll(
  Layer.effect(
    MachineClients,
    RcMap.make({
      // WARN(cast): A fake answers only the calls these tests make.
      lookup: (address) =>
        Effect.succeed(fakeClient(address) as unknown as MachineClient),
    })
  ),
  Layer.succeed(Keychain, {
    get: (key) => Effect.sync(() => items.get(key) ?? null),
    remove: (key) =>
      Effect.sync(() => {
        items.delete(key)
      }),
    set: (key, value) =>
      Effect.sync(() => {
        items.set(key, value)
      }),
  }),
  // WARN(cast): A fake answers only the calls pairing makes.
  Layer.succeed(ApiClient, {
    AttestMachine: () => Effect.void,
    GetMachineLink: () => Effect.succeed({ publicKey: KEY }),
    IdentifyMachineAttestation: () => Effect.succeed({ id: 'u1' }),
  } as never)
)

const run = <A, E>(effect: Effect.Effect<A, E, Layer.Success<typeof layers>>) =>
  Effect.runPromise(Effect.result(Effect.provide(effect, layers)))

const pairing = {
  browserId: 'b1',
  key: KEY,
  machineId: MACHINE_ID,
  name: 'Work laptop',
  secret: SECRET,
}

beforeEach(() => {
  captured.length = 0
  items.clear()
  listed.clear()
  listed.add(MACHINE_ID)
  machinePairings.set({ [MACHINE_ID]: pairing })
  machineSide.failure = null
  machineSide.hello = 'proven'
  machineSide.protocol = MACHINE_PROTOCOL
  machineSide.unpaired.length = 0
  sessionUser.set({ email: 'a@b.c', id: 'u1', name: 'A' })
})

const status = async () => {
  const result = await run(checkMachine(pairing))
  return Result.isSuccess(result) ? result.success : null
}

test('a machine that cannot prove the pairing is unreachable, and one that forgot it is forgotten here too', async () => {
  machineSide.hello = 'unproven'
  expect(await status()).toMatchObject({ state: 'unreachable' })
  expect(machinePairings.get()).toHaveProperty(MACHINE_ID)
  machineSide.hello = 'forgot'
  expect(await status()).toEqual({ state: 'forgotten' })
  expect(machinePairings.get()).toEqual({})
})

test('a machine below the protocol minimum is outdated, and proven ones are connected', async () => {
  expect(await status()).toEqual({ state: 'connected' })
  machineSide.protocol = MIN_MACHINE_PROTOCOL - 1
  expect(await status()).toEqual({ state: 'outdated' })
  expect(captured).toContainEqual(['machine_outdated', undefined])
})

const executeFailure = async (failure: unknown) => {
  machineSide.failure = failure
  const result = await run(
    Effect.andThen(MachineQueries, (queries) =>
      queries.calls(pairing).ExecuteQuery({} as never)
    ).pipe(Effect.provide(machineQueriesLayer))
  )
  return Result.isFailure(result) ? result.failure : null
}

test.each([
  new NeedsSecrets({ connectionId: 'c1', fields: ['password'] }),
  new Unconfirmed({ connectionId: 'c1' }),
  new UnknownHostKey({
    hostKey: { fingerprint: 'f', host: 'h', keyType: 'ed25519' },
  }),
])(
  '%p, a question only the machine can answer, is never answered from this iPhone',
  async (failure) => {
    const mapped = await executeFailure(failure)
    expect(mapped).toBeInstanceOf(MachineFailed)
    expect(mapped).toMatchObject({ reason: failure._tag })
    expect(String((mapped as { message: string }).message)).toContain(
      'Open this connection in Tamery on that computer'
    )
  }
)

test('disconnecting revokes on the machine first, even one below the protocol minimum', async () => {
  machineSide.protocol = MIN_MACHINE_PROTOCOL - 1
  const result = await run(machine.disconnect(pairing))
  expect(result).toEqual(Result.succeed(true))
  expect(machineSide.unpaired).toEqual([SECRET])
  expect(machinePairings.get()).toEqual({})
  expect(captured).toContainEqual(['machine_unpaired', { revoked: true }])
})

test('a disconnect the machine never confirmed keeps the pairing, so it can be retried', async () => {
  machineSide.hello = 'offline'
  expect(await run(machine.disconnect(pairing))).toEqual(Result.succeed(false))
  expect(machineSide.unpaired).toEqual([])
  expect(machinePairings.get()).toHaveProperty(MACHINE_ID)
  expect(await run(machine.unpair(pairing))).toEqual(Result.succeed(false))
  expect(machinePairings.get()).toEqual({})
  expect(captured).toContainEqual(['machine_unpaired', { revoked: false }])
})

test('the secret never goes to a machine that cannot prove the pairing', async () => {
  machineSide.hello = 'unproven'
  expect(await run(machine.disconnect(pairing))).toEqual(Result.succeed(false))
  expect(machineSide.unpaired).toEqual([])
})

const pair = (confirm: () => boolean = () => true) =>
  run(
    machine.pair({
      confirmCode: () => Effect.sync(confirm),
      isListed: () => listed.has(MACHINE_ID),
      machineId: MACHINE_ID,
      onCode: () => null,
    })
  )

test('a pairing is kept once Tamery vouches and the user confirms the code', async () => {
  machinePairings.set({})
  const result = await pair()
  expect(Result.isSuccess(result)).toBe(true)
  expect(machinePairings.get()[MACHINE_ID]?.secret).toBe(SECRET)
  expect(machineSide.unpaired).toEqual([])
})

test('a machine below the protocol minimum is revoked before anything is kept', async () => {
  machinePairings.set({})
  machineSide.protocol = MIN_MACHINE_PROTOCOL - 1
  const result = await pair()
  expect(Result.isFailure(result)).toBe(true)
  expect(String(Result.isFailure(result) && result.failure.message)).toContain(
    'npm i -g tamery'
  )
  expect(machineSide.unpaired).toEqual([SECRET])
  expect(machinePairings.get()).toEqual({})
})

test.each([
  ['sign-out', () => sessionUser.set(null)],
  ['the machine’s removal', () => listed.delete(MACHINE_ID)],
] as const)(
  'a pairing that finishes after %s is revoked, never kept',
  async (_, leave) => {
    machinePairings.set({})
    const result = await pair(() => {
      leave()
      return true
    })
    expect(Result.isFailure(result)).toBe(true)
    expect(machineSide.unpaired).toEqual([SECRET])
    expect(machinePairings.get()).toEqual({})
  }
)
