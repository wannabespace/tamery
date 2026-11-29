import { Schema } from 'effect'

export class ProviderRefused extends Schema.TaggedError<ProviderRefused>()(
  'ProviderRefused',
  { status: Schema.NullOr(Schema.Number), type: Schema.String }
) {}

export class ProviderFailure extends Schema.TaggedError<ProviderFailure>()(
  'ProviderFailure',
  { type: Schema.String }
) {}

export const ProviderErrorSchema = Schema.Union([
  ProviderRefused,
  ProviderFailure,
])

export type ProviderError = typeof ProviderErrorSchema.Type
