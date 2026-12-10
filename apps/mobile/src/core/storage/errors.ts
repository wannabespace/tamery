import { Redacted, Schema } from 'effect'

const KEYCHAIN_LOCKED =
  "Tamery couldn't use this iPhone's keychain, so saved connections stay locked. Unlock your iPhone and try again."
const KEYCHAIN_FAILED =
  "Tamery couldn't use this iPhone's keychain. Try again, or restart your iPhone if it keeps happening."

export class KeychainFailed extends Schema.TaggedError<KeychainFailed>()(
  'KeychainFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

// WARN(engine): expo-secure-store gives every keychain failure one code; only errSecInteractionNotAllowed's reason text tells a locked iPhone apart.
export const keychainFailed = (cause: unknown) =>
  new KeychainFailed({
    cause: Redacted.make(cause),
    message: String(cause).includes('User interaction is not allowed')
      ? KEYCHAIN_LOCKED
      : KEYCHAIN_FAILED,
  })

export class LocalDataNotErased extends Schema.TaggedError<LocalDataNotErased>()(
  'LocalDataNotErased',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class DeviceKeyUnusable extends Schema.TaggedError<DeviceKeyUnusable>()(
  'DeviceKeyUnusable',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}
