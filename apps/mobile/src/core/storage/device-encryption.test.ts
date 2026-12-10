import { expect, test } from 'bun:test'

import { Effect, Exit, Layer, Redacted } from 'effect'

import { DeviceEncryption } from './device-encryption'
import { keychainFailed } from './errors'
import { Keychain } from './keychain'

const makeKeychain = (items = new Map<string, string>()) => {
  const calls = { set: 0 }
  let locked = false
  const unlessLocked = <A>(run: () => A) =>
    locked
      ? Effect.fail(
          keychainFailed(new Error('User interaction is not allowed.'))
        )
      : Effect.sync(run)
  return {
    calls,
    items,
    layer: Layer.succeed(Keychain, {
      get: (key) => unlessLocked(() => items.get(key) ?? null),
      remove: (key) =>
        unlessLocked(() => {
          items.delete(key)
        }),
      set: (key, value) =>
        unlessLocked(() => {
          calls.set += 1
          items.set(key, value)
        }),
    }),
    lock: () => {
      locked = true
    },
  }
}

const withEncryption = <A, E>(
  keychain: ReturnType<typeof makeKeychain>,
  program: (encryption: typeof DeviceEncryption.Service) => Effect.Effect<A, E>
) =>
  Effect.runPromiseExit(
    Effect.andThen(Effect.service(DeviceEncryption), program).pipe(
      Effect.provide(Layer.provide(DeviceEncryption.layer, keychain.layer))
    )
  )

test('encrypts and decrypts with a key minted once in the keychain', async () => {
  const keychain = makeKeychain()
  const exit = await withEncryption(keychain, (encryption) =>
    Effect.gen(function* roundTrip() {
      const [first, second] = yield* Effect.all(
        [
          encryption.encrypt(Redacted.make('postgres://u:p@host/db')),
          encryption.encrypt(Redacted.make('other')),
        ],
        { concurrency: 'unbounded' }
      )
      return [
        yield* encryption.decrypt(first),
        yield* encryption.decrypt(second),
      ]
    })
  )

  expect(Exit.isSuccess(exit)).toBe(true)
  expect(Exit.isSuccess(exit) && exit.value.map(Redacted.value)).toEqual([
    'postgres://u:p@host/db',
    'other',
  ])
  expect(keychain.calls.set).toBe(1)
})

test('another process reading the same keychain item decrypts', async () => {
  const keychain = makeKeychain()
  const encrypted = await withEncryption(keychain, (encryption) =>
    encryption.encrypt(Redacted.make('secret'))
  )
  const decrypted = await withEncryption(keychain, (encryption) =>
    Exit.isSuccess(encrypted)
      ? encryption.decrypt(encrypted.value)
      : Effect.die('no ciphertext')
  )

  expect(Exit.isSuccess(decrypted) && Redacted.value(decrypted.value)).toBe(
    'secret'
  )
})

test('a locked keychain fails KeychainFailed and never mints a key', async () => {
  const keychain = makeKeychain()
  keychain.lock()
  const exit = await withEncryption(keychain, (encryption) =>
    encryption.encrypt(Redacted.make('secret'))
  )

  expect(Exit.isFailure(exit) && String(exit.cause)).toContain('KeychainFailed')
  expect(keychain.calls.set).toBe(0)
  expect(keychain.items.size).toBe(0)
})

test('a stored key that cannot be imported fails DeviceKeyUnusable', async () => {
  const keychain = makeKeychain(new Map([['device-key', 'AAAA']]))
  const exit = await withEncryption(keychain, (encryption) =>
    encryption.encrypt(Redacted.make('secret'))
  )

  expect(Exit.isFailure(exit) && String(exit.cause)).toContain(
    'DeviceKeyUnusable'
  )
  expect(keychain.calls.set).toBe(0)
})

test('a string encrypted under another key fails DeviceKeyUnusable', async () => {
  const encrypted = await withEncryption(makeKeychain(), (encryption) =>
    encryption.encrypt(Redacted.make('secret'))
  )
  const exit = await withEncryption(makeKeychain(), (encryption) =>
    Exit.isSuccess(encrypted)
      ? encryption.decrypt(encrypted.value)
      : Effect.die('no ciphertext')
  )

  expect(Exit.isFailure(exit) && String(exit.cause)).toContain(
    'DeviceKeyUnusable'
  )
})

test('reset removes the key so the next load mints a new one', async () => {
  const keychain = makeKeychain()
  const exit = await withEncryption(keychain, (encryption) =>
    Effect.gen(function* reset() {
      yield* encryption.encrypt(Redacted.make('secret'))
      const before = keychain.items.get('device-key')
      yield* encryption.reset
      yield* encryption.encrypt(Redacted.make('secret'))
      return [before, keychain.items.get('device-key')]
    })
  )

  expect(Exit.isSuccess(exit)).toBe(true)
  const [before, after] = Exit.isSuccess(exit) ? exit.value : []
  expect(before).toBeString()
  expect(after).toBeString()
  expect(after).not.toBe(before)
})
