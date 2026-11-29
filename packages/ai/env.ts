import process from 'node:process'

import { Schema } from 'effect'

export const env = Schema.decodeUnknownSync(
  Schema.Struct({
    MISTRAL_API_KEY: Schema.optionalKey(Schema.String),
    OPENROUTER_API_KEY: Schema.String,
    REDIS_CA: Schema.optionalKey(Schema.String),
    REDIS_URL: Schema.String,
  })
)(process.env)
