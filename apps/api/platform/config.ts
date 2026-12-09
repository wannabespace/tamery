import { Config, Context, Effect, Layer, Schema, Struct } from 'effect'

const secret = Schema.Redacted(Schema.String)
const longSecret = Schema.Redacted(Schema.String.check(Schema.isMinLength(32)))

const fields = {
  ALERTS_EMAIL: Schema.String,
  API_URL: Schema.String,
  BANNER_TEXT: Schema.optionalKey(Schema.String),
  BETTER_AUTH_SECRET: longSecret,
  GITHUB_CLIENT_ID: Schema.String,
  GITHUB_CLIENT_SECRET: secret,
  GITHUB_TOKEN: secret,
  GOOGLE_CLIENT_ID: Schema.String,
  GOOGLE_CLIENT_SECRET: secret,
  GOOGLE_CLOUD_PROJECT: Schema.optionalKey(Schema.String),
  MAIN_URL: Schema.String,
  MIN_DESKTOP_VERSION: Schema.NumberFromString,
  MISTRAL_API_KEY: secret,
  NODE_ENV: Schema.Literals(['production', 'development', 'test']),
  OPENROUTER_API_KEY: secret,
  POSTHOG_TOKEN: Schema.optionalKey(Schema.String),
  PROXY_SHARED_SECRET: longSecret,
  REDIS_CA: Schema.optionalKey(Schema.String),
  REDIS_URL: secret,
  RESEND_API_KEY: secret,
  S3_ACCESS_KEY_ID: Schema.String,
  S3_BUCKET: Schema.String,
  S3_ENDPOINT: Schema.String,
  S3_SECRET_ACCESS_KEY: secret,
  STRIPE_PORTAL_CONFIGURATION_ID: Schema.String,
  STRIPE_PRO_ANNUAL_PRICE_ID: Schema.String,
  STRIPE_PRO_MONTH_PRICE_ID: Schema.String,
  STRIPE_SECRET_KEY: secret,
  STRIPE_TEAM_ANNUAL_PRICE_ID: Schema.String,
  STRIPE_TEAM_MONTH_PRICE_ID: Schema.String,
  STRIPE_WEBHOOK_SECRET: secret,
  TODESKTOP_WEBHOOK_SECRET: secret,
  WEB_URL: Schema.optionalKey(Schema.String),
}

const DEV_OPTIONAL = [
  'ALERTS_EMAIL',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'GITHUB_TOKEN',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'MIN_DESKTOP_VERSION',
  'MISTRAL_API_KEY',
  'OPENROUTER_API_KEY',
  'RESEND_API_KEY',
  'STRIPE_PORTAL_CONFIGURATION_ID',
  'STRIPE_PRO_ANNUAL_PRICE_ID',
  'STRIPE_PRO_MONTH_PRICE_ID',
  'STRIPE_SECRET_KEY',
  'STRIPE_TEAM_ANNUAL_PRICE_ID',
  'STRIPE_TEAM_MONTH_PRICE_ID',
  'STRIPE_WEBHOOK_SECRET',
  'TODESKTOP_WEBHOOK_SECRET',
] as const

const strict = Schema.Struct(fields)
const development = strict.mapFields(
  Struct.mapPick(DEV_OPTIONAL, Schema.optionalKey)
)

const make = Effect.gen(function* makeApiConfig() {
  const nodeEnv = yield* Config.Literals(
    ['production', 'development', 'test'],
    'NODE_ENV'
  )
  return yield* Config.schema<typeof development.Type>(
    nodeEnv === 'development' ? development : strict
  )
})

export class ApiConfig extends Context.Service<
  ApiConfig,
  Effect.Success<typeof make>
>()('platform/ApiConfig') {
  static readonly layer = Layer.effect(this, make)
}
