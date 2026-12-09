import { setupPortlessEnvs } from '@tamery/shared/net/portless-env-node'
import { Url } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import pkg from '../package.json' with { type: 'json' }

if (!import.meta.env.API_URL) {
  setupPortlessEnvs({
    API_URL: 'api.local.tamery',
    MAIN_URL: 'main.local.tamery',
    WEB_URL: 'app.local.tamery',
  })
}

export const env = Schema.decodeUnknownSync(
  Schema.Struct({
    API_URL: Url,
    MAIN_URL: Url,
    POSTHOG_TOKEN: Schema.NullOr(Schema.String),
    VERSION: Schema.String,
    WEB_URL: Url,
  })
)({
  API_URL: import.meta.env.API_URL,
  MAIN_URL: import.meta.env.MAIN_URL,
  POSTHOG_TOKEN: import.meta.env.POSTHOG_TOKEN || null,
  VERSION: pkg.version,
  WEB_URL: import.meta.env.WEB_URL,
})
