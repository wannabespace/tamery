import { Effect, Layer, ManagedRuntime } from 'effect'
import Constants from 'expo-constants'

import { LiveApi } from './api/live-api'
import { SystemBrowser } from './auth/system-browser'
import { bearerToken } from './auth/token'
import { updateRequired } from './auth/update-required'
import { EngineLive } from './engine'
import { env } from './env'
import { DeviceEncryption } from './storage/device-encryption'
import { SecureKeychain } from './storage/secure-keychain'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    LiveApi,
    SystemBrowser,
    Layer.provideMerge(DeviceEncryption.layer, SecureKeychain),
    EngineLive({
      bearer: Effect.sync(() => bearerToken.get() ?? undefined),
      onUpdateRequired: () => updateRequired.set(true),
      url: env.PROXY_URL,
      version: Constants.expoConfig?.version,
    })
  )
)

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
