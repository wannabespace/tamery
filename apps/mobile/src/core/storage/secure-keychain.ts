import { Effect, Layer } from 'effect'
import * as SecureStore from 'expo-secure-store'

import { KeychainLocked } from './errors'
import { Keychain } from './keychain'

const options = {
  keychainAccessible: SecureStore.AFTER_FIRST_UNLOCK_THIS_DEVICE_ONLY,
}

const guard = <A>(operation: () => Promise<A>) =>
  Effect.tryPromise({
    catch: () => new KeychainLocked(),
    try: operation,
  })

export const SecureKeychain = Layer.succeed(Keychain, {
  get: (key) => guard(() => SecureStore.getItemAsync(key, options)),
  remove: (key) => guard(() => SecureStore.deleteItemAsync(key, options)),
  set: (key, value) =>
    guard(() => SecureStore.setItemAsync(key, value, options)),
})
