import { Layer, ManagedRuntime } from 'effect'

import { DeviceEncryption } from './device-encryption'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(DeviceEncryption.layer)
)

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
