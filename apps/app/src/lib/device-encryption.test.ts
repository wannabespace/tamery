import { expect, mock, test } from 'bun:test'

import { Effect, Fiber, Redacted } from 'effect'

const loading = Promise.withResolvers<undefined>()
const ready = Promise.withResolvers<undefined>()
const stored: { encryptionKey: CryptoKey | null } = { encryptionKey: null }
const set = mock((value: typeof stored) => {
  stored.encryptionKey = value.encryptionKey
  return Promise.resolve()
})

mock.module('seitu/web', () => ({
  createIndexedDb: () => ({
    get ready() {
      loading.resolve(undefined)
      return ready.promise
    },
    stores: { 'encryption-key': { get: () => stored, set } },
  }),
  createIndexedDbStorage: () => null,
}))
mock.module('sonner', () => ({ toast: { error: () => {} } }))
mock.module('./restart-to-unlock', () => ({ restartToUnlock: () => {} }))
Object.assign(globalThis, { window: {} })

const { DeviceEncryption } = await import('./device-encryption')

test('a caller leaving while the key loads leaves one key for every caller', async () => {
  const program = Effect.gen(function* deviceKeyRace() {
    const encryption = yield* DeviceEncryption
    const left = yield* Effect.forkChild(
      encryption.encrypt(Redacted.make('left'))
    )
    yield* Effect.promise(() => loading.promise)
    const interrupted = yield* Effect.forkChild(Fiber.interrupt(left))
    yield* Effect.sleep(0)
    const next = yield* Effect.forkChild(
      encryption.encrypt(Redacted.make('kept'))
    )
    yield* Effect.sleep(0)
    ready.resolve(undefined)
    yield* Fiber.join(interrupted)
    const encrypted = yield* Fiber.join(next)
    return yield* encryption.decrypt(encrypted)
  }).pipe(Effect.provide(DeviceEncryption.layer))

  const decrypted = await Effect.runPromise(program)

  expect(Redacted.value(decrypted)).toBe('kept')
  expect(set).toHaveBeenCalledTimes(1)
})
