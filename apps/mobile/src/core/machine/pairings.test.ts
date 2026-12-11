import { beforeEach, expect, test } from 'bun:test'

import { machineLink } from '@tamery/shared/machine-link'
import { Effect, Layer } from 'effect'

import { Keychain } from '../storage/keychain'
import {
  clearPairing,
  forgetPairings,
  machinePairings,
  PAIRINGS_ITEM,
  restorePairings,
  savePairing,
} from './pairings'

const items = new Map<string, string>()

const keychain = Layer.succeed(Keychain, {
  get: (key) => Effect.sync(() => items.get(key) ?? null),
  remove: (key) =>
    Effect.sync(() => {
      items.delete(key)
    }),
  set: (key, value) =>
    Effect.sync(() => {
      items.set(key, value)
    }),
})

const run = <A, E>(effect: Effect.Effect<A, E, Keychain>) =>
  Effect.runPromise(Effect.provide(effect, keychain))

const pairing = (secret = 'secret') => ({
  browserId: 'b1',
  key: machineLink.encodeKey(machineLink.keyPair().publicKey),
  machineId: 'm1',
  name: 'Work laptop',
  secret,
})

beforeEach(() => {
  items.clear()
  machinePairings.set({})
})

test('a pairing is kept in the Keychain and read back from it after a restart', async () => {
  const saved = pairing()
  await run(savePairing(saved, () => true))
  expect(items.get(PAIRINGS_ITEM)).toContain('secret')
  machinePairings.set({})
  await run(restorePairings)
  expect(machinePairings.get()).toEqual({ m1: saved })
})

test('an unreadable Keychain entry reads as no pairings', async () => {
  items.set(PAIRINGS_ITEM, '{"m1":{"secret":1}}')
  await run(restorePairings)
  expect(machinePairings.get()).toEqual({})
})

test('a late answer for a replaced pairing never clears the new one', async () => {
  const fresh = pairing('new')
  await run(savePairing(fresh, () => true))
  await run(clearPairing(pairing('old')))
  expect(machinePairings.get()).toEqual({ m1: fresh })
  await run(clearPairing(fresh))
  expect(machinePairings.get()).toEqual({})
  expect(items.has(PAIRINGS_ITEM)).toBe(false)
})

test('forgetting every pairing removes the Keychain entry', async () => {
  await run(savePairing(pairing(), () => true))
  await run(forgetPairings)
  expect(items.has(PAIRINGS_ITEM)).toBe(false)
  expect(machinePairings.get()).toEqual({})
})

test('a pairing that finishes after sign-out or its machine is removed is not stored', async () => {
  expect(await run(savePairing(pairing(), () => false))).toBe(false)
  expect(machinePairings.get()).toEqual({})
  expect(items.has(PAIRINGS_ITEM)).toBe(false)
})
