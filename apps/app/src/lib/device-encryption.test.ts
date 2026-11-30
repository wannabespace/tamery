import { beforeEach, expect, mock, test } from 'bun:test'

import { Effect, Exit, Fiber, Layer, Redacted } from 'effect'

const stored: { encryptionKey: CryptoKey | null } = { encryptionKey: null }
const hydrate = mock(() => Promise.resolve({ ...stored }))
const set = mock((value: typeof stored) => {
  stored.encryptionKey = value.encryptionKey
  return Promise.resolve()
})

let lockQueue: Promise<unknown> = Promise.resolve()
const request = (_name: string, run: () => Promise<unknown>) => {
  const result = lockQueue.then(run)
  lockQueue = result.catch(() => null)
  return result
}

mock.module('seitu/web', () => ({
  createIndexedDb: () => ({
    stores: { 'encryption-key': { hydrate, set } },
  }),
  createIndexedDbStorage: () => null,
}))
mock.module('sonner', () => ({ toast: { error: () => {} } }))
mock.module('./restart-to-unlock', () => ({ restartToUnlock: () => {} }))
Object.assign(globalThis, { window: {} })
Object.defineProperty(navigator, 'locks', { value: { request } })

const { DeviceEncryption } = await import('./device-encryption')

const openTab = () =>
  Effect.provide(
    Effect.service(DeviceEncryption),
    Layer.fresh(DeviceEncryption.layer)
  )

beforeEach(() => {
  stored.encryptionKey = null
  hydrate.mockClear()
  set.mockClear()
})

test('a caller leaving while the key loads leaves one key for every caller', async () => {
  const loading = Promise.withResolvers<undefined>()
  const ready = Promise.withResolvers<undefined>()
  hydrate.mockImplementationOnce(async () => {
    const read = { ...stored }
    loading.resolve(undefined)
    await ready.promise
    return read
  })

  const program = Effect.gen(function* deviceKeyRace() {
    const encryption = yield* openTab()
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
  })

  const decrypted = await Effect.runPromise(program)

  expect(Redacted.value(decrypted)).toBe('kept')
  expect(set).toHaveBeenCalledTimes(1)
})

test('a failed load fails every waiting caller and the next call loads again', async () => {
  hydrate.mockImplementationOnce(() => Promise.reject(new Error('blocked')))

  const program = Effect.gen(function* deviceKeyRetry() {
    const encryption = yield* openTab()
    const failed = yield* Effect.all(
      [
        Effect.exit(encryption.encrypt(Redacted.make('first'))),
        Effect.exit(encryption.encrypt(Redacted.make('second'))),
      ],
      { concurrency: 'unbounded' }
    )
    const encrypted = yield* encryption.encrypt(Redacted.make('retried'))
    const decrypted = yield* encryption.decrypt(encrypted)
    return { decrypted, failed }
  })

  const { decrypted, failed } = await Effect.runPromise(program)

  expect(failed.map(Exit.isFailure)).toEqual([true, true])
  expect(Redacted.value(decrypted)).toBe('retried')
  expect(hydrate).toHaveBeenCalledTimes(2)
})

test('two tabs loading the key at once store one key', async () => {
  const program = Effect.gen(function* deviceKeyTabs() {
    const [first, second] = yield* Effect.all([openTab(), openTab()])
    const [encrypted] = yield* Effect.all(
      [
        first.encrypt(Redacted.make('shared')),
        second.encrypt(Redacted.make('other')),
      ],
      { concurrency: 'unbounded' }
    )
    return yield* second.decrypt(encrypted)
  })

  const decrypted = await Effect.runPromise(program)

  expect(Redacted.value(decrypted)).toBe('shared')
  expect(set).toHaveBeenCalledTimes(1)
})
