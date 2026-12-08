import { decryptWithKey, encryptWithKey } from '@tamery/shared/crypto/web'
import { Duration, Effect, Exit, Redacted, Semaphore } from 'effect'
import type { safeStorage } from 'electron'

import { KeychainLocked, storeWriteFailed } from '../errors'

const KEY_BYTES = 32

interface KeyStore {
  delete: (key: 'wrappedKey') => void
  get: (key: 'wrappedKey') => string | undefined
  has: (key: 'wrappedKey') => boolean
  set: (key: 'wrappedKey', value: string) => void
}

type Keychain = Pick<
  typeof safeStorage,
  | 'decryptStringAsync'
  | 'encryptStringAsync'
  | 'getSelectedStorageBackend'
  | 'isAsyncEncryptionAvailable'
>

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

export const makeDeviceEncryption = (store: KeyStore, keychain: Keychain) => {
  const saveKey = (encoded: Redacted.Redacted<string>) =>
    Effect.tryPromise(() =>
      keychain.encryptStringAsync(Redacted.value(encoded))
    ).pipe(
      Effect.andThen((wrapped) =>
        Effect.try({
          catch: storeWriteFailed,
          try: () => store.set('wrappedKey', wrapped.toString('base64')),
        })
      )
    )

  // WARN(contract): A denied prompt must read as locked, never as a wrong key, which the renderer resets.
  const unwrapKey = Effect.gen(function* unwrapKey() {
    const wrapped = store.get('wrappedKey')
    if (!wrapped) {
      return yield* new KeychainLocked()
    }
    const decrypted = yield* Effect.tryPromise(() =>
      keychain.decryptStringAsync(Buffer.from(wrapped, 'base64'))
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

  return Effect.gen(function* make() {
    const [deviceKey, forgetKey] = yield* Effect.cachedInvalidateWithTTL(
      unwrapKey,
      Duration.infinity
    )

    const create = Effect.gen(function* create() {
      if (store.has('wrappedKey')) {
        return true
      }
      const available = yield* Effect.promise(() =>
        keychain.isAsyncEncryptionAvailable()
      )
      const plainText =
        process.platform === 'linux' &&
        keychain.getSelectedStorageBackend() === 'basic_text'
      if (!available || plainText) {
        return false
      }
      const encoded = Redacted.make(
        Buffer.from(crypto.getRandomValues(new Uint8Array(KEY_BYTES))).toString(
          'base64'
        )
      )
      // WARN(contract): Only a keychain refusal answers false, as the renderer then encrypts with its IndexedDB key for good, so a failed write must fail.
      return yield* saveKey(encoded).pipe(
        Effect.andThen(forgetKey),
        Effect.as(true),
        Effect.catchTag('UnknownError', () => Effect.succeed(false))
      )
    })

    // WARN(race): A reset waits out a creation in flight, or that creation would save a key the reset just deleted.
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
}
