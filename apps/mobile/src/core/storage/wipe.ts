import { Effect } from 'effect'

import { clearDb } from './database'
import { DeviceEncryption } from './device-encryption'

// WARN(security): The device key goes first: once it is gone, a failed wipe leaves no readable connection string behind.
export const wipeLocalData = Effect.andThen(DeviceEncryption, (encryption) =>
  Effect.andThen(encryption.reset, clearDb)
)
