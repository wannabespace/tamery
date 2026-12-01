import process from 'node:process'

import { defineConfig } from 'drizzle-kit'
import { z } from 'zod'

// WARN(contract): Not ./env: the migrate job gets DATABASE_URL alone, and ./env asserts the encryption secrets.
const { DATABASE_URL, NODE_ENV } = z
  .object({ DATABASE_URL: z.string(), NODE_ENV: z.string().optional() })
  .parse(process.env)

export default defineConfig({
  dbCredentials: {
    url: DATABASE_URL,
  },
  dialect: 'postgresql',
  ...(NODE_ENV === 'test' && { driver: 'pglite' }),
  out: './migrations',
  schema: './schema/index.ts',
})
