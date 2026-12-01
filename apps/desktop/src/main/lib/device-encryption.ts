import { Context, Layer } from 'effect'
import type { Effect } from 'effect'
import { safeStorage } from 'electron'

import { makeDeviceEncryption } from './device-key'
import { createPrivateStore } from './private-store'

const make = makeDeviceEncryption(
  createPrivateStore<{ wrappedKey?: string }>({ name: 'encryption-key' }),
  safeStorage
)

export class DeviceEncryption extends Context.Service<
  DeviceEncryption,
  Effect.Success<typeof make>
>()('desktop/DeviceEncryption') {
  static readonly layer = Layer.effect(this, make)
}
