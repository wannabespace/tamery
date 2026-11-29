import process from 'node:process'

import { envType as dbEnvType } from '@tamery/db/env'
import { setupPortlessEnvs } from '@tamery/shared/portless-env'
import { type } from 'arktype'

export const nodeEnv = type('"production" | "development" | "test"').assert(
  process.env.NODE_ENV
)

if (nodeEnv === 'development') {
  setupPortlessEnvs({
    API_URL: 'api.local.tamery',
    MAIN_URL: 'main.local.tamery',
  })
}

const envType = type({
  ALERTS_EMAIL: 'string',
  API_URL: 'string',
  BANNER_TEXT: 'string?',
  BETTER_AUTH_SECRET: 'string >= 32',
  CONTEXT7_API_KEY: 'string',
  EXA_API_KEY: 'string',
  GITHUB_CLIENT_ID: 'string',
  GITHUB_CLIENT_SECRET: 'string',
  GITHUB_TOKEN: 'string',
  GOOGLE_CLIENT_ID: 'string',
  GOOGLE_CLIENT_SECRET: 'string',
  MAIN_URL: 'string',
  MIN_DESKTOP_VERSION: type('string').pipe(Number),
  MISTRAL_API_KEY: 'string',
  OPENROUTER_API_KEY: 'string',
  POSTHOG_TOKEN: 'string?',
  PROXY_SHARED_SECRET: 'string >= 32',
  REDIS_CA: 'string?',
  REDIS_URL: 'string',
  RESEND_API_KEY: 'string',
  S3_ACCESS_KEY_ID: 'string',
  S3_BUCKET: 'string',
  S3_ENDPOINT: 'string',
  S3_SECRET_ACCESS_KEY: 'string',
  STRIPE_PORTAL_CONFIGURATION_ID: 'string',
  STRIPE_PRO_ANNUAL_PRICE_ID: 'string',
  STRIPE_PRO_MONTH_PRICE_ID: 'string',
  STRIPE_SECRET_KEY: 'string',
  STRIPE_TEAM_ANNUAL_PRICE_ID: 'string',
  STRIPE_TEAM_MONTH_PRICE_ID: 'string',
  STRIPE_WEBHOOK_SECRET: 'string',
  TODESKTOP_WEBHOOK_SECRET: 'string',
}).merge(dbEnvType)

const devOptionalEnvs = [
  'MIN_DESKTOP_VERSION',
  'ALERTS_EMAIL',
  'STRIPE_SECRET_KEY',
  'STRIPE_WEBHOOK_SECRET',
  'STRIPE_PORTAL_CONFIGURATION_ID',
  'STRIPE_PRO_MONTH_PRICE_ID',
  'STRIPE_PRO_ANNUAL_PRICE_ID',
  'STRIPE_TEAM_MONTH_PRICE_ID',
  'STRIPE_TEAM_ANNUAL_PRICE_ID',
  'RESEND_API_KEY',
  'OPENROUTER_API_KEY',
  'MISTRAL_API_KEY',
  'GOOGLE_CLIENT_ID',
  'GOOGLE_CLIENT_SECRET',
  'GITHUB_CLIENT_ID',
  'GITHUB_CLIENT_SECRET',
  'EXA_API_KEY',
  'CONTEXT7_API_KEY',
  'GITHUB_TOKEN',
  'TODESKTOP_WEBHOOK_SECRET',
] satisfies (keyof typeof envType.infer)[]

const devOptional = new Set<string>(devOptionalEnvs)

export const env =
  nodeEnv === 'production' || nodeEnv === 'test'
    ? envType.assert(process.env)
    : envType
        .omit(...devOptionalEnvs)
        .merge(envType.pick(...devOptionalEnvs).partial())
        .assert(
          // oxlint-disable-next-line tamery/no-comments
          // `.env.example` lists these empty, and `partial()` admits a missing key but never an empty value.
          Object.fromEntries(
            Object.entries(process.env).filter(
              ([key, value]) => value !== '' || !devOptional.has(key)
            )
          )
        )
