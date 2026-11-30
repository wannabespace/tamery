import { decryptWithKey, encryptWithKey } from '@tamery/shared/crypto-web'
import {
  Context,
  Duration,
  Effect,
  Exit,
  Layer,
  Redacted,
  Semaphore,
} from 'effect'
import { safeStorage } from 'electron'

import { KeychainLocked, storeWriteFailed } from '../errors'
import { createPrivateStore } from './private-store'

const KEY_BYTES = 32

const store = createPrivateStore<{ wrappedKey?: string }>({
  name: 'encryption-key',
})

const importKey = (encoded: Redacted.Redacted<string>) =>
  Effect.promise(() =>
    crypto.subtle.importKey(
      'raw',
      new Uint8Array(Buffer.from(Redacted.value(encoded), 'base64')),
      'AES-GCM',
      false,
      ['encrypt', 'decrypt']
    )
  )

const saveKey = (encoded: Redacted.Redacted<string>) =>
  Effect.tryPromise(() =>
    safeStorage.encryptStringAsync(Redacted.value(encoded))
  ).pipe(
    Effect.andThen((wrapped) =>
      Effect.try({
        catch: storeWriteFailed,
        try: () => store.set('wrappedKey', wrapped.toString('base64')),
      })
    )
  )

// WARN: A denied prompt must read as locked, never as a wrong key, which the renderer resets.
const unwrapKey = Effect.gen(function* unwrapKey() {
  const wrapped = store.get('wrappedKey')
  if (!wrapped) {
    return yield* new KeychainLocked()
  }
  const decrypted = yield* Effect.tryPromise(() =>
    safeStorage.decryptStringAsync(Buffer.from(wrapped, 'base64'))
  ).pipe(Effect.mapError(() => new KeychainLocked()))
  if (!decrypted.result) {
    return yield* new KeychainLocked()
  }
  const encoded = Redacted.make(decrypted.result)
  if (decrypted.shouldReEncrypt) {
    yield* Effect.ignore(saveKey(encoded))
  }
  return yield* importKey(encoded)
})

const make = Effect.gen(function* makeDeviceEncryption() {
  const [deviceKey, forgetKey] = yield* Effect.cachedInvalidateWithTTL(
    unwrapKey,
    Duration.infinity
  )

  const create = Effect.gen(function* create() {
    if (store.has('wrappedKey')) {
      return true
    }
    const available = yield* Effect.promise(() =>
      safeStorage.isAsyncEncryptionAvailable()
    )
    const plainText =
      process.platform === 'linux' &&
      safeStorage.getSelectedStorageBackend() === 'basic_text'
    if (!available || plainText) {
      return false
    }
    const encoded = Redacted.make(
      Buffer.from(crypto.getRandomValues(new Uint8Array(KEY_BYTES))).toString(
        'base64'
      )
    )
    // WARN: Only a keychain refusal answers false: the renderer then encrypts with its IndexedDB key for good, so a failed write must fail.
    return yield* saveKey(encoded).pipe(
      Effect.andThen(forgetKey),
      Effect.as(true),
      Effect.catchTag('UnknownError', () => Effect.succeed(false))
    )
  })

  // WARN: A reset waits out a creation in flight, or that creation would save a key the reset just deleted.
  const creating = yield* Semaphore.make(1)
  const [createKey, forgetCreation] = yield* Effect.cachedInvalidateWithTTL(
    creating.withPermit(create),
    (exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero)
  )

  return {
    createKey,
    decrypt: (encrypted: string) =>
      Effect.andThen(deviceKey, (key) =>
        Effect.promise(() => decryptWithKey(key, encrypted))
      ),
    encrypt: (text: string) =>
      Effect.andThen(deviceKey, (key) =>
        Effect.promise(() => encryptWithKey(key, text))
      ),
    reset: creating.withPermit(
      Effect.all([forgetKey, forgetCreation]).pipe(
        Effect.andThen(
          Effect.try({
            catch: storeWriteFailed,
            try: () => store.delete('wrappedKey'),
          })
        )
      )
    ),
  }
})

export class DeviceEncryption extends Context.Service<
  DeviceEncryption,
  Effect.Success<typeof make>
>()('desktop/DeviceEncryption') {
  static readonly layer = Layer.effect(this, make)
}
