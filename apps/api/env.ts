import process from 'node:process'

import { envType as dbEnvType } from '@tamery/db/env'
import { setupPortlessEnvs } from '@tamery/shared/portless-env'
import { z } from 'zod'

export const nodeEnv = z
  .enum(['production', 'development', 'test'])
  .parse(process.env.NODE_ENV)

if (nodeEnv === 'development') {
  setupPortlessEnvs({
    API_URL: 'api.local.tamery',
    MAIN_URL: 'main.local.tamery',
  })
}

const envType = z.object({
  ALERTS_EMAIL: z.string(),
  API_URL: z.string(),
  BANNER_TEXT: z.string().optional(),
  BETTER_AUTH_SECRET: z.string().min(32),
  CONTEXT7_API_KEY: z.string(),
  EXA_API_KEY: z.string(),
  GITHUB_CLIENT_ID: z.string(),
  GITHUB_CLIENT_SECRET: z.string(),
  GITHUB_TOKEN: z.string(),
  GOOGLE_CLIENT_ID: z.string(),
  GOOGLE_CLIENT_SECRET: z.string(),
  MAIN_URL: z.string(),
  MIN_DESKTOP_VERSION: z.string().transform(Number),
  MISTRAL_API_KEY: z.string(),
  OPENROUTER_API_KEY: z.string(),
  POSTHOG_TOKEN: z.string().optional(),
  PROXY_SHARED_SECRET: z.string().min(32),
  REDIS_CA: z.string().optional(),
  REDIS_URL: z.string(),
  RESEND_API_KEY: z.string(),
  S3_ACCESS_KEY_ID: z.string(),
  S3_BUCKET: z.string(),
  S3_ENDPOINT: z.string(),
  S3_SECRET_ACCESS_KEY: z.string(),
  STRIPE_PORTAL_CONFIGURATION_ID: z.string(),
  STRIPE_PRO_ANNUAL_PRICE_ID: z.string(),
  STRIPE_PRO_MONTH_PRICE_ID: z.string(),
  STRIPE_SECRET_KEY: z.string(),
  STRIPE_TEAM_ANNUAL_PRICE_ID: z.string(),
  STRIPE_TEAM_MONTH_PRICE_ID: z.string(),
  STRIPE_WEBHOOK_SECRET: z.string(),
  TODESKTOP_WEBHOOK_SECRET: z.string(),
  ...dbEnvType.shape,
})

const devOptionalEnvs = {
  MIN_DESKTOP_VERSION: true,
  ALERTS_EMAIL: true,
  STRIPE_SECRET_KEY: true,
  STRIPE_WEBHOOK_SECRET: true,
  STRIPE_PORTAL_CONFIGURATION_ID: true,
  STRIPE_PRO_MONTH_PRICE_ID: true,
  STRIPE_PRO_ANNUAL_PRICE_ID: true,
  STRIPE_TEAM_MONTH_PRICE_ID: true,
  STRIPE_TEAM_ANNUAL_PRICE_ID: true,
  RESEND_API_KEY: true,
  OPENROUTER_API_KEY: true,
  MISTRAL_API_KEY: true,
  GOOGLE_CLIENT_ID: true,
  GOOGLE_CLIENT_SECRET: true,
  GITHUB_CLIENT_ID: true,
  GITHUB_CLIENT_SECRET: true,
  EXA_API_KEY: true,
  CONTEXT7_API_KEY: true,
  GITHUB_TOKEN: true,
  TODESKTOP_WEBHOOK_SECRET: true,
} as const satisfies { [K in keyof z.input<typeof envType>]?: true }

export const env =
  nodeEnv === 'production' || nodeEnv === 'test'
    ? envType.parse(process.env)
    : envType.partial(devOptionalEnvs).parse(
        // WARN: `.env.example` lists these empty, and an empty value must read as unset.
        Object.fromEntries(
          Object.entries(process.env).filter(
            ([key, value]) =>
              value !== '' || !Object.hasOwn(devOptionalEnvs, key)
          )
        )
      )
