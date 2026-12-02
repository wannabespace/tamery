import { beforeAll, beforeEach, expect, test } from 'bun:test'
import { cp, mkdtemp, readdir } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import process from 'node:process'

import { Effect, Layer, ManagedRuntime, Option } from 'effect'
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
const migrationDatabase = `${database.pathname.slice(1)}_migration`
await admin.query(`DROP DATABASE IF EXISTS "${migrationDatabase}"`)
await admin.query(`CREATE DATABASE "${migrationDatabase}"`)
await admin.end()

const { db } = await import('@tamery/db')
const { AiFeature } = await import('@tamery/ai/usage')
const { drizzle } = await import('drizzle-orm/node-postgres')
const { users } = await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { AiProviders } = await import('./ai-providers')
const { AiUsage } = await import('./ai-usage')
const { Credits } = await import('./credits')
const { PaidCallsBusy } = await import('@tamery/shared/errors/billing')
const { MAX_AI_PROVIDERS } = await import('@tamery/shared/ai-provider')
const { Db } = await import('~/platform/db')
let creditsOn = true
let slotFree = true
const aiProviders = await ManagedRuntime.make(
  AiProviders.layer.pipe(
    Layer.provide(
      Layer.mergeAll(
        Db.layer,
        Layer.succeed(Credits, {
          canUseAi: () => Effect.sync(() => creditsOn),
          inPaidSlot: <A, E, R>(
            _userId: string,
            call: Effect.Effect<A, E, R>
          ) => (slotFree ? call : Effect.fail(new PaidCallsBusy())),
        } as never),
        Layer.succeed(AiUsage, { telemetry: () => ({}) } as never)
      )
    )
  )
).runPromise(AiProviders)
const run = Effect.runPromise

const migrationsFolder = new URL(
  '../../../../packages/db/migrations',
  import.meta.url
).pathname

beforeAll(async () => {
  await migrate(db, { migrationsFolder })
})

let userId = ''

beforeEach(async () => {
  creditsOn = true
  slotFree = true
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

const scope = { feature: AiFeature.ChatTitle, userId: 'user' }

const addAgent = (agentId = 'claude') =>
  run(
    aiProviders.add(userId, {
      agentId,
      baseUrl: null,
      family: 'Anthropic',
      key: null,
      kind: 'agent',
      model: null,
      name: 'Claude Code',
    })
  )

const ids = async () => {
  const rows = await run(aiProviders.list(userId))
  return rows.map(({ id }) => id)
}

const payerFor = async (pinnedId?: string) =>
  run(
    aiProviders.payFor(
      {
        aiProviders: await run(aiProviders.enabled(userId)),
        subscription: null as never,
        user: { id: userId },
      },
      pinnedId
    )
  )

const payer = async () => {
  const payFor = await payerFor()
  if (!payFor) {
    throw new Error('no payer')
  }
  return payFor
}

const ask = async () => {
  const { answer } = await payer()
  return run(
    answer(scope, (provider) =>
      provider.kind === 'openai' ? null : Effect.succeed(provider.kind)
    ).pipe(Effect.map(Option.getOrNull))
  )
}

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

test('a reorder of a stale list, or one with an agent below another provider, changes nothing', async () => {
  await add('openai')
  await addAgent()
  const before = await ids()

  const stale = await run(aiProviders.reorder(userId, before.slice(1)))
  const agentBelow = await run(aiProviders.reorder(userId, before.toReversed()))

  expect([stale, agentBelow]).toEqual([false, false])
  expect(await kinds()).toEqual(['agent', 'openai', 'tamery'])
})

test('Tamery credits are stored on the first read, last and on, and move like any row', async () => {
  const [tamery] = await ids()
  await add('openai')

  expect(tamery).toMatch(/^[\da-f]{8}-[\da-f]{4}-7/u)
  expect(await ids()).toEqual([expect.any(String), tamery])
  const listed = await ids()
  expect(await run(aiProviders.reorder(userId, listed.toReversed()))).toBe(true)
  expect(await kinds()).toEqual(['tamery', 'openai'])
})

test('a full list refuses another provider but still replaces a stored one', async () => {
  await add('openai')
  await Promise.all(
    Array.from({ length: MAX_AI_PROVIDERS - 2 }, (_, index) =>
      addAgent(`agent-${index}`)
    )
  )

  expect(await add('anthropic')).toBe(false)
  expect(await add('openai')).toBe(true)
  expect(await ids()).toHaveLength(MAX_AI_PROVIDERS)
})

test('every feature tries the providers in the user order, skipping agents and moving on after a failure', async () => {
  await addAgent()
  await add('openai')
  await add('anthropic')
  const tried: string[] = []
  const { providers, answer } = await payer()

  const result = await run(
    answer(scope, (provider) =>
      Effect.suspend(() => {
        tried.push(provider.kind)
        return provider.kind === 'openai'
          ? Effect.fail('limited')
          : Effect.succeed(provider.kind)
      })
    )
  )

  expect(providers.map(({ kind }) => kind)).toEqual([
    'openai',
    'anthropic',
    'tamery',
  ])
  expect(tried).toEqual(['openai', 'anthropic'])
  expect(result).toEqual(Option.some('anthropic'))
})

test('Tamery credits answer only in a free paid slot, after keys that cannot do the feature', async () => {
  await add('openai')

  expect(await ask()).toBe('tamery')
  slotFree = false
  await expect(ask()).rejects.toBeInstanceOf(PaidCallsBusy)
})

test('credits that cannot pay leave Tamery out of every payer', async () => {
  await add('openai')
  creditsOn = false

  const { providers } = await payer()

  expect(providers.map(({ kind }) => kind)).toEqual(['openai'])
})

test('a chat pinned to one provider pays with it alone, and with nobody when it cannot pay or is gone', async () => {
  await add('openai')
  await add('anthropic')
  const [openai, , tamery] = await ids()

  const pinned = await payerFor(openai)
  creditsOn = false

  expect(pinned?.providers.map(({ kind }) => kind)).toEqual(['openai'])
  expect(await payerFor(tamery)).toBeNull()
  expect(await payerFor(v7())).toBeNull()
})

test('the migration copies keys in order and keeps credits on only for users with no enabled key', async () => {
  const before = await mkdtemp(path.join(tmpdir(), 'migrations-'))
  const listed = await readdir(migrationsFolder)
  const folders = listed.toSorted()
  const added = folders.findLast((folder) => folder.endsWith('_ai_providers'))
  await Promise.all(
    folders
      .filter((folder) => folder !== added)
      .map((folder) =>
        cp(path.join(migrationsFolder, folder), path.join(before, folder), {
          recursive: true,
        })
      )
  )
  const client = new Client({
    connectionString: Object.assign(new URL(DATABASE_URL), {
      pathname: `/${migrationDatabase}`,
    }).href,
  })
  await client.connect()
  const migrated = drizzle({ client })
  await migrate(migrated, { migrationsFolder: before })
  const [withKey, keyOff] = [v7(), v7()]
  await client.query(
    'INSERT INTO users (id, email, name, normalized_email) VALUES ($1, $2, $2, $2), ($3, $4, $4, $4)',
    [withKey, `${withKey}@tamery.test`, keyOff, `${keyOff}@tamery.test`]
  )
  await client.query(
    `INSERT INTO ai_keys (id, created_at, enabled, key, provider, user_id) VALUES
      ($1, now() - interval '1 hour', true, 'later-in-list', 'openai', $3),
      ($2, now() - interval '2 hours', false, 'first-in-list', 'anthropic', $3),
      ($4, now(), false, 'off', 'openai', $5)`,
    [v7(), v7(), withKey, v7(), keyOff]
  )

  await migrate(migrated, { migrationsFolder })

  const { rows } = await client.query(
    'SELECT user_id, kind, enabled, key, position FROM ai_providers ORDER BY user_id, position'
  )
  const { rowCount: keysKept } = await client.query('SELECT 1 FROM ai_keys')
  const { rowCount: agentKept } = await client.query(
    "SELECT 1 FROM information_schema.columns WHERE table_name = 'chats' AND column_name = 'agent'"
  )
  await client.end()
  expect(rows).toEqual(
    [
      {
        enabled: false,
        key: 'first-in-list',
        kind: 'anthropic',
        position: 0,
        user_id: withKey,
      },
      {
        enabled: true,
        key: 'later-in-list',
        kind: 'openai',
        position: 1,
        user_id: withKey,
      },
      {
        enabled: false,
        key: null,
        kind: 'tamery',
        position: 2,
        user_id: withKey,
      },
      {
        enabled: false,
        key: 'off',
        kind: 'openai',
        position: 0,
        user_id: keyOff,
      },
      {
        enabled: true,
        key: null,
        kind: 'tamery',
        position: 1,
        user_id: keyOff,
      },
    ].toSorted(
      (a, b) => a.user_id.localeCompare(b.user_id) || a.position - b.position
    )
  )
  expect([keysKept, agentKept]).toEqual([3, 1])
})
