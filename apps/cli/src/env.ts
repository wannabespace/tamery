import { setupPortlessEnvs } from '@tamery/shared/portless-env'
import { Schema } from 'effect'

import pkg from '../package.json' with { type: 'json' }

if (!import.meta.env.API_URL) {
  setupPortlessEnvs({
    API_URL: 'api.local.tamery',
    MAIN_URL: 'main.local.tamery',
    WEB_URL: 'app.local.tamery',
  })
}

const url = Schema.String.check(
  Schema.makeFilter((value: string) => URL.canParse(value), {
    expected: 'a URL',
  })
)

export const env = Schema.decodeUnknownSync(
  Schema.Struct({
    API_URL: url,
    MAIN_URL: url,
    POSTHOG_TOKEN: Schema.NullOr(Schema.String),
    VERSION: Schema.String,
    WEB_URL: url,
  })
)({
  API_URL: import.meta.env.API_URL,
  MAIN_URL: import.meta.env.MAIN_URL,
  POSTHOG_TOKEN: import.meta.env.POSTHOG_TOKEN || null,
  VERSION: pkg.version,
  WEB_URL: import.meta.env.WEB_URL,
})
