import process from 'node:process'

import { setupPortlessEnvs } from '@tamery/shared/net/portless-env-node'
import { Schema } from 'effect'

export const nodeEnv = Schema.decodeUnknownSync(
  Schema.Literals(['production', 'development', 'test'])
)(process.env.NODE_ENV)

if (nodeEnv === 'development') {
  setupPortlessEnvs({
    API_URL: 'api.local.tamery',
    MAIN_URL: 'main.local.tamery',
  })
}

const envSchema = Schema.Struct({
  API_URL: Schema.String,
  MAIN_URL: Schema.String,
  PROXY_SHARED_SECRET: Schema.String.check(Schema.isMinLength(32)),
})

export const env = Schema.decodeUnknownSync(envSchema)(process.env)
