import { beforeAll, beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import { Effect, Layer, ManagedRuntime } from 'effect'
import { Client } from 'pg'
import { v7 } from 'uuid'

const DATABASE_URL =
  process.env.TEST_DATABASE_URL ??
  'postgres://postgres:postgres@localhost:5432/tamery_test'

Object.assign(process.env, {
  DATABASE_URL,
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  NODE_ENV: 'test',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})

mock.module('~/env', () => ({ env: {} }))
mock.module('~/lib/redis', () => ({ redis: {} }))
mock.module('~/lib/resend', () => ({ sendEmail: () => Promise.resolve(true) }))

const database = new URL(DATABASE_URL)
const admin = new Client({
  connectionString: Object.assign(new URL(DATABASE_URL), {
    pathname: '/postgres',
  }).href,
})
await admin.connect()
const { rowCount } = await admin.query(
  'SELECT 1 FROM pg_database WHERE datname = $1',
  [database.pathname.slice(1)]
)
if (!rowCount) {
  await admin.query(`CREATE DATABASE "${database.pathname.slice(1)}"`)
}
await admin.end()

const { db } = await import('@tamery/db')
const { users } = await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { AiProviders } = await import('./ai-providers')
const { AiUsage } = await import('./ai-usage')
const { Credits } = await import('./credits')
const { Db } = await import('~/platform/db')
const aiProviders = await ManagedRuntime.make(
  AiProviders.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(Credits, {} as never),
        Layer.succeed(AiUsage, {} as never)
      )
    )
  )
).runPromise(AiProviders)
const run = Effect.runPromise

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: new URL(
      '../../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

let userId = ''

beforeEach(async () => {
  await db.execute('TRUNCATE users CASCADE')
  userId = v7()
  const email = `${userId}@tamery.test`
  await db
    .insert(users)
    .values({ email, id: userId, name: email, normalizedEmail: email })
})

const add = (kind: 'anthropic' | 'openai') =>
  run(
    aiProviders.add(userId, {
      agentId: null,
      baseUrl: null,
      family: null,
      key: `${kind}-key`,
      kind,
      model: null,
      name: null,
    })
  )

const kinds = async () => {
  const rows = await run(aiProviders.list(userId))
  return rows.map(({ kind }) => kind)
}

test('a new provider goes just above Tamery credits', async () => {
  expect(await kinds()).toEqual(['tamery'])

  await add('openai')
  await add('anthropic')

  expect(await kinds()).toEqual(['openai', 'anthropic', 'tamery'])
})

test('a new provider stays above credits the user moved up', async () => {
  await add('openai')
  const rows = await run(aiProviders.list(userId))
  await run(aiProviders.reorder(userId, rows.map(({ id }) => id).toReversed()))

  await add('anthropic')

  expect(await kinds()).toEqual(['anthropic', 'tamery', 'openai'])
})
