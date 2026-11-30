import { beforeEach, expect, test } from 'bun:test'

import { NodeRedis } from '@effect/platform-node'
import { Effect, Layer, ManagedRuntime } from 'effect'

import { MachineAttestations } from './attestation'

const store = new Map<string, string>()
const redis = {
  getDel: (key: string) => {
    const value = store.get(key) ?? null
    store.delete(key)
    return Promise.resolve(value)
  },
  set: (key: string, value: string, options: { condition?: 'NX' }) => {
    if (!(options.condition === 'NX' && store.has(key))) {
      store.set(key, value)
    }
    return Promise.resolve()
  },
}

const attestations = await ManagedRuntime.make(
  MachineAttestations.layer.pipe(
    Layer.provide(
      Layer.succeed(NodeRedis.NodeRedis, { client: redis } as never)
    )
  )
).runPromise(MachineAttestations)
const run = Effect.runPromise

const NONCE = 'a'.repeat(64)
const ORIGIN = 'http://127.0.0.1:26380'

beforeEach(() => {
  store.clear()
})

test('an attestation is taken once', async () => {
  await run(attestations.set(NONCE, ORIGIN, 'user-1'))
  expect(await run(attestations.take(NONCE, ORIGIN))).toBe('user-1')
  expect(await run(attestations.take(NONCE, ORIGIN))).toBeNull()
})

test('a nonce attested for one machine URL is not found for another', async () => {
  await run(attestations.set(NONCE, ORIGIN, 'user-1'))
  expect(
    await run(attestations.take(NONCE, 'https://relay.example'))
  ).toBeNull()
})

test('a live attestation cannot be overwritten by someone who learned its nonce', async () => {
  await run(attestations.set(NONCE, ORIGIN, 'user-1'))
  await run(attestations.set(NONCE, ORIGIN, 'user-2'))
  expect(await run(attestations.take(NONCE, ORIGIN))).toBe('user-1')
})
