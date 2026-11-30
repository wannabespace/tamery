import process from 'node:process'

import { z } from 'zod'

export const nodeEnv = z
  .enum(['production', 'development', 'test'])
  .parse(process.env.NODE_ENV)

const keyring = z
  .string()
  .refine(
    (secrets) =>
      secrets.split(',').every((secret) => secret.trim().length >= 32),
    'must be comma-separated keys of at least 32 characters each'
  )

export const envType = z.object({
  DATABASE_URL: z.string(),
  ENCRYPTION_SECRET: keyring,
  USER_KEY_SECRET: keyring,
})

export const env = envType.parse(process.env)
