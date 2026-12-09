import { Layer, ManagedRuntime } from 'effect'

import { LiveApi } from './api/live-api'
import { SystemBrowser } from './auth/system-browser'
import { DeviceEncryption } from './storage/device-encryption'
import { SecureKeychain } from './storage/secure-keychain'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(
    LiveApi,
    SystemBrowser,
    Layer.provideMerge(DeviceEncryption.layer, SecureKeychain)
  )
)

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
