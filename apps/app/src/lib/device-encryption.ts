import { decryptWithKey, encryptWithKey } from '@tamery/shared/crypto-web'
import { isKeychainLocked } from '@tamery/shared/keychain'
import { toError } from '@tamery/shared/utils'
import { Context, Duration, Effect, Exit, Layer, Redacted } from 'effect'
import { createIndexedDb, createIndexedDbStorage } from 'seitu/web'
import { toast } from 'sonner'
import { z } from 'zod'

import { DeviceKeyUnusable, KeychainLocked } from './errors'
import { restartToUnlock } from './restart-to-unlock'

const db = createIndexedDb({
  name: 'secure-storage',
  stores: {
    'encryption-key': createIndexedDbStorage({
      defaultValues: {
        encryptionKey: null,
      },
      schemas: {
        encryptionKey: z.instanceof(CryptoKey).nullable(),
      },
    }),
  },
})

const storage = db.stores['encryption-key']

interface Cipher {
  decrypt: (encrypted: string) => Promise<string>
  encrypt: (text: string) => Promise<string>
}

const cipher = (key: CryptoKey): Cipher => ({
  decrypt: (encrypted) => decryptWithKey(key, encrypted),
  encrypt: (text) => encryptWithKey(key, text),
})

// WARN: IndexedDB key first: strings encrypted under one key never decrypt under the other. A load keeps running after its callers leave, so every load, in any tab, takes the lock and re-reads the key inside it, or two loads each store a key.
const loadCipher = () =>
  navigator.locks.request('tamery:device-key', async (): Promise<Cipher> => {
    const { encryptionKey } = await storage.hydrate()
    if (encryptionKey) {
      return cipher(encryptionKey)
    }

    const keychain = window.electron?.deviceEncryption
    if (keychain && (await keychain.createKey())) {
      return keychain
    }

    const generated = await crypto.subtle.generateKey(
      { length: 256, name: 'AES-GCM' },
      false,
      ['encrypt', 'decrypt']
    )
    await storage.set({ encryptionKey: generated })
    return cipher(generated)
  })

const toDeviceKeyError = (cause: unknown) =>
  isKeychainLocked(cause)
    ? new KeychainLocked()
    : new DeviceKeyUnusable({
        cause: Redacted.make(cause),
        message: toError(cause).message,
      })

const toastLocked = (error: KeychainLocked) =>
  Effect.sync(() => {
    toast.error(error.message, {
      action: { label: 'Restart', onClick: restartToUnlock },
      id: 'keychain-locked',
    })
  })

const make = Effect.gen(function* makeDeviceEncryption() {
  const [deviceCipher, forgetCipher] = yield* Effect.cachedInvalidateWithTTL(
    Effect.tryPromise({ catch: toDeviceKeyError, try: loadCipher }),
    (exit) => (Exit.isSuccess(exit) ? Duration.infinity : Duration.zero)
  )

  const run = <A>(operation: (deviceKey: Cipher) => Promise<A>) =>
    Effect.andThen(deviceCipher, (deviceKey) =>
      Effect.tryPromise({
        catch: toDeviceKeyError,
        try: () => operation(deviceKey),
      }).pipe(Effect.tapErrorTag('KeychainLocked', toastLocked))
    )

  return {
    decrypt: (encrypted: string) =>
      run((deviceKey) => deviceKey.decrypt(encrypted)).pipe(
        Effect.map((text) => Redacted.make(text))
      ),
    encrypt: (text: Redacted.Redacted<string>) =>
      run((deviceKey) => deviceKey.encrypt(Redacted.value(text))),
    reset: Effect.andThen(forgetCipher, () =>
      Effect.promise(() =>
        Promise.all([
          storage.set({ encryptionKey: null }),
          window.electron?.deviceEncryption.reset(),
        ])
      )
    ),
  }
})

export class DeviceEncryption extends Context.Service<
  DeviceEncryption,
  Effect.Success<typeof make>
>()('app/DeviceEncryption') {
  static readonly layer = Layer.effect(this, make)
}

export const resetDeviceEncryption = Effect.andThen(
  DeviceEncryption,
  (encryption) => encryption.reset
)
