import { base64ToBytes, bytesToBase64 } from '@tamery/shared/crypto/base64'
import { decryptWithKey, encryptWithKey } from '@tamery/shared/crypto/web'
import { toError } from '@tamery/shared/utils'
import { Context, Duration, Effect, Exit, Layer, Redacted } from 'effect'

import { DeviceKeyUnusable } from './errors'
import { Keychain } from './keychain'

const KEY_ITEM = 'device-key'
const KEY_BYTES = 32

const toUnusable = (cause: unknown) =>
  new DeviceKeyUnusable({
    cause: Redacted.make(cause),
    message: toError(cause).message,
  })

const importKey = (encoded: string) =>
  Effect.tryPromise({
    catch: toUnusable,
    try: () =>
      crypto.subtle.importKey('raw', base64ToBytes(encoded), 'AES-GCM', false, [
        'encrypt',
        'decrypt',
      ]),
  })

const make = Effect.gen(function* makeDeviceEncryption() {
  const keychain = yield* Keychain

  // WARN(race): A key change orphans every encrypted string, and a load outlives its callers, so two loads would each store a key.
  const [deviceKey, forgetKey] = yield* Effect.cachedInvalidateWithTTL(
    Effect.gen(function* loadKey() {
      const stored = yield* keychain.get(KEY_ITEM)
      if (stored) {
        return yield* importKey(stored)
      }
      const generated = bytesToBase64(
        crypto.getRandomValues(new Uint8Array(KEY_BYTES))
      )
      yield* keychain.set(KEY_ITEM, generated)
      return yield* importKey(generated)
    }),
    (exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero)
  )

  return {
    decrypt: (encrypted: string) =>
      Effect.andThen(deviceKey, (key) =>
        Effect.tryPromise({
          catch: toUnusable,
          try: () => decryptWithKey(key, encrypted),
        })
      ).pipe(Effect.map((text) => Redacted.make(text))),
    encrypt: (text: Redacted.Redacted<string>) =>
      Effect.andThen(deviceKey, (key) =>
        Effect.tryPromise({
          catch: toUnusable,
          try: () => encryptWithKey(key, Redacted.value(text)),
        })
      ),
    reset: Effect.andThen(forgetKey, () => keychain.remove(KEY_ITEM)),
  }
})

export class DeviceEncryption extends Context.Service<
  DeviceEncryption,
  Effect.Success<typeof make>
>()('mobile/DeviceEncryption') {
  static readonly layer = Layer.effect(this, make)
}
