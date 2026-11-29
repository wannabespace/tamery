import { Layer, ManagedRuntime } from 'effect'

import { QueryTransport } from '~/core/runtime/dialects/transport'

import { DeviceEncryption } from './device-encryption'

export const runtime = ManagedRuntime.make(
  Layer.mergeAll(DeviceEncryption.layer, QueryTransport.layer)
)

export type AppServices = ManagedRuntime.ManagedRuntime.Services<typeof runtime>
