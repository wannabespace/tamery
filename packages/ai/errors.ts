import { Schema } from 'effect'

/** WARN: Redacted: the provider's own error carries request and response bodies, so encoding, JSON and logs show only `<redacted>`. */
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
