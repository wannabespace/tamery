import { Effect } from 'effect'

import { clearDb } from './database'
import { DeviceEncryption } from './device-encryption'

export const wipeLocalData = Effect.andThen(DeviceEncryption, (encryption) =>
  Effect.all([clearDb, encryption.reset], { discard: true })
)
