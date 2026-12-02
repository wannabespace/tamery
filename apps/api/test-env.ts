import process from 'node:process'

// WARN(engine): `@tamery/db` and `@tamery/ai` validate their env on import and CI has no `.env`, so every test starts from these, never a developer's database.
export const TEST_DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/tamery_test'

Object.assign(process.env, {
  DATABASE_URL: TEST_DATABASE_URL,
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  NODE_ENV: 'test',
  OPENROUTER_API_KEY: 'test-openrouter-key',
  REDIS_URL: 'redis://127.0.0.1:1',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})
