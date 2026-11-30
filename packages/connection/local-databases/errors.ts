import { Schema } from 'effect'

export class FinderFailed extends Schema.TaggedError<FinderFailed>()(
  'FinderFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}

export class KeychainDenied extends Schema.TaggedError<KeychainDenied>()(
  'KeychainDenied',
  { message: Schema.String }
) {}

export class KeychainFailed extends Schema.TaggedError<KeychainFailed>()(
  'KeychainFailed',
  { cause: Schema.Redacted(Schema.Unknown), message: Schema.String }
) {}
