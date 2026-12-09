import { Effect, Schema } from 'effect'

const withMessage = (message: string) => ({
  message: Schema.String.pipe(
    Schema.withConstructorDefault(Effect.succeed(message))
  ),
})

export class KeychainLocked extends Schema.TaggedError<KeychainLocked>()(
  'KeychainLocked',
  withMessage(
    "Tamery couldn't use this iPhone's keychain, so saved connections stay locked. Unlock your iPhone and try again."
  )
) {}

export class DeviceKeyUnusable extends Schema.TaggedError<DeviceKeyUnusable>()(
  'DeviceKeyUnusable',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}
