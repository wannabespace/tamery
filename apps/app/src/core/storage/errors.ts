import { KEYCHAIN_LOCKED_ERROR } from '@tamery/shared/desktop/keychain'
import { Effect, Schema } from 'effect'

const withMessage = (message: string) => ({
  message: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed(message))
  ),
})

/** WARN(sync): Carries `KEYCHAIN_LOCKED_ERROR` as its message: `isKeychainLocked` matches it by message. */
export class KeychainLocked extends Schema.TaggedError<KeychainLocked>()(
  'KeychainLocked',
  withMessage(KEYCHAIN_LOCKED_ERROR)
) {}

export class DeviceKeyUnusable extends Schema.TaggedError<DeviceKeyUnusable>()(
  'DeviceKeyUnusable',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class ChangeNotSynced extends Schema.TaggedError<ChangeNotSynced>()(
  'ChangeNotSynced',
  withMessage('awaitChange timed out')
) {}
