import { Schema } from 'effect'

/** WARN(security): The provider's error carries request and response bodies, so it stays Redacted in encoding, JSON and logs. */
const cause = Schema.Redacted(Schema.Unknown)

export class ProviderRefused extends Schema.TaggedError<ProviderRefused>()(
  'ProviderRefused',
  { cause, status: Schema.NullOr(Schema.Number), type: Schema.String }
) {}

export class ProviderFailure extends Schema.TaggedError<ProviderFailure>()(
  'ProviderFailure',
  { cause, type: Schema.String }
) {}

export const ProviderErrorSchema = Schema.Union([
  ProviderRefused,
  ProviderFailure,
])

export type ProviderError = typeof ProviderErrorSchema.Type
