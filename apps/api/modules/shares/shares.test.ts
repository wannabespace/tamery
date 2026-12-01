import { beforeAll, beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { ShareRefresh } from '@tamery/shared/enums/share-refresh'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  FreeShareLimitReached,
  ShareLocked,
  ShareNotFound,
  ShareNotSynced,
  ShareReadOnly,
  ShareTargetGone,
  TooManyPasswordAttempts,
  WrongSharePassword,
} from '@tamery/shared/errors/shares'
import type { Permissions } from '@tamery/shared/permissions'
import { getPermissions } from '@tamery/shared/permissions'
import { NEW_SHARE } from '@tamery/shared/share'
import type { ShareSaveInput } from '@tamery/shared/share'
import { eq } from 'drizzle-orm'
import { Duration, Effect, Layer, ManagedRuntime, Redacted } from 'effect'
import { RateLimiter } from 'effect/persistence'
import { createPermix } from 'permix'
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

const allow = () => Effect.succeed({} as RateLimiter.ConsumeResult)
const refuse = () =>
  Effect.fail(
    new RateLimiter.RateLimiterError({
      reason: new RateLimiter.RateLimitExceeded({
        key: '',
        limit: 0,
        remaining: 0,
        retryAfter: Duration.zero,
      }),
    })
  )
const consume =
  mock<
    () => Effect.Effect<RateLimiter.ConsumeResult, RateLimiter.RateLimiterError>
  >(allow)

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
const {
  connections,
  connectionsResources,
  members,
  shares,
  users,
  workspaceEncryptionKeys,
  workspaces,
} = await import('@tamery/db/schema')
const { encrypt } = await import('@tamery/shared/crypto-node')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')
const { workspacesLayer } = await import('~/modules/workspaces')
const { permissions } = await import('~/orpc/permissions')
const { BackgroundWork } = await import('~/platform/background')
const { ApiConfig } = await import('~/platform/config')
const { Db } = await import('~/platform/db')
const { ShareAccess, Shares } = await import('.')

const runtime = ManagedRuntime.make(
  Layer.mergeAll(Shares.layer, ShareAccess.layer).pipe(
    Layer.provide(workspacesLayer),
    Layer.provide(
      Layer.mergeAll(
        BackgroundWork.layer,
        Db.layer,
        Layer.succeed(ApiConfig, {
          BETTER_AUTH_SECRET: Redacted.make('test-better-auth-secret'),
        } as never),
        Layer.succeed(RateLimiter.RateLimiter, { consume } as never)
      )
    )
  )
)
const [service, access] = await runtime.runPromise(
  Effect.all([Shares, ShareAccess])
)
const failure = <A, E extends Error>(effect: Effect.Effect<A, E>) =>
  Effect.runPromise(
    Effect.flip(effect).pipe(Effect.map((error) => error.constructor))
  )

const onFreePlan = Effect.provideService(
  permissions.Tag,
  createPermix<Permissions>(
    getPermissions({ hasAiProvider: false, subscription: null })
  )
)

beforeAll(async () => {
  await migrate(db, {
    migrationsFolder: new URL(
      '../../../../packages/db/migrations',
      import.meta.url
    ).pathname,
  })
})

let userId = ''
let workspaceId = ''
let connectionId = ''
let resourceId = ''

beforeEach(async () => {
  consume.mockClear()
  consume.mockImplementation(allow)
  await db.execute('TRUNCATE users, workspaces CASCADE')
  userId = v7()
  await db.insert(users).values({
    email: `${userId}@tamery.test`,
    id: userId,
    name: 'Author',
    normalizedEmail: `${userId}@tamery.test`,
  })
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: 'Team', slug: v7() })
    .returning({ id: workspaces.id })
  workspaceId = workspace?.id ?? ''
  await db.insert(members).values({ role: 'editor', userId, workspaceId })
  const secret = v7()
  await db.insert(workspaceEncryptionKeys).values({ secret, workspaceId })
  const [connection] = await db
    .insert(connections)
    .values({
      connectionString: encrypt({
        secret,
        text: 'postgres://user:secret@host/default',
      }),
      isPasswordExists: true,
      name: 'Production',
      syncType: SyncType.Cloud,
      type: ConnectionType.Postgres,
      workspaceId,
    })
    .returning({ id: connections.id })
  connectionId = connection?.id ?? ''
  const [resource] = await db
    .insert(connectionsResources)
    .values({ connectionId, name: 'analytics' })
    .returning({ id: connectionsResources.id })
  resourceId = resource?.id ?? ''
})

const KEEP_PASSWORD = { kind: 'keep' } as const

const shareInput = (
  password: ShareSaveInput['password'] = KEEP_PASSWORD
): ShareSaveInput => ({
  columnTypes: [{ id: 'id', type: 'uuid' }],
  columns: [{ id: 'id', kind: 'text', type: 'uuid' }],
  connectionResourceId: resourceId,
  description: null,
  expiresAt: null,
  filters: [],
  id: NEW_SHARE,
  maxRows: 100,
  name: 'Orders',
  orderBy: {},
  password,
  refresh: ShareRefresh.Hour,
  schema: 'public',
  table: 'orders',
})

const save = (input = shareInput()) =>
  service.save(userId, input).pipe(onFreePlan)

test('the free plan saves up to its limit', async () => {
  await Effect.runPromise(Effect.all([save(), save(), save()]))

  expect(await failure(save())).toBe(FreeShareLimitReached)
  expect(await db.$count(shares)).toBe(3)
})

test('an expired share no longer counts against the free plan', async () => {
  await Effect.runPromise(Effect.all([save(), save(), save()]))
  await db.update(shares).set({ expiresAt: new Date(Date.now() - 1000) })

  expect(await Effect.runPromise(save())).toHaveProperty('id')
})

test('a viewer cannot share and a connection without Full sync cannot be shared', async () => {
  await db
    .update(members)
    .set({ role: 'viewer' })
    .where(eq(members.userId, userId))
  expect(await failure(save())).toBe(ShareReadOnly)

  await db
    .update(members)
    .set({ role: 'editor' })
    .where(eq(members.userId, userId))
  await db
    .update(connections)
    .set({ syncType: SyncType.CloudWithoutSecrets })
    .where(eq(connections.id, connectionId))
  expect(await failure(save())).toBe(ShareNotSynced)
})

test('updating a share of another table is refused', async () => {
  const { id } = (await Effect.runPromise(save())) ?? { id: '' }

  expect(await failure(save({ ...shareInput(), id, table: 'customers' }))).toBe(
    ShareTargetGone
  )
})

const resolve = (
  id: string,
  unlock: { password: string } | null = null,
  token: string | null = null
) =>
  access.resolve({
    id,
    token,
    unlock: unlock && { client: '203.0.113.7', ...unlock },
  })

test('resolving an open share returns its resource database and hides the author', async () => {
  const { id } = (await Effect.runPromise(save())) ?? { id: '' }

  const share = await Effect.runPromise(resolve(id))

  expect(share.connectionString).toBe('postgres://user:secret@host/analytics')
  expect(share.token).toBeNull()
  expect(share).not.toHaveProperty('passwordHash')
  expect(share).not.toHaveProperty('userId')
})

test('a password share asks for the password, counts the attempt, then trusts its token', async () => {
  const { id } = (await Effect.runPromise(
    save(shareInput({ kind: 'set', password: 'correct horse' }))
  )) ?? { id: '' }

  expect(await failure(resolve(id))).toBe(ShareLocked)
  expect(await failure(resolve(id, { password: 'wrong guess' }))).toBe(
    WrongSharePassword
  )
  expect(consume).toHaveBeenCalledTimes(2)

  const { token } = await Effect.runPromise(
    resolve(id, { password: 'correct horse' })
  )
  expect(token).toMatch(/^[\da-f]{64}$/u)
  expect(await Effect.runPromise(resolve(id, null, token))).toHaveProperty(
    'name',
    'Orders'
  )
})

test('a rate-limited viewer is refused before the password is checked', async () => {
  const { id } = (await Effect.runPromise(
    save(shareInput({ kind: 'set', password: 'correct horse' }))
  )) ?? { id: '' }
  consume.mockImplementation(refuse)

  expect(await failure(resolve(id, { password: 'correct horse' }))).toBe(
    TooManyPasswordAttempts
  )
})

test('a password change turns away viewers holding the old token', async () => {
  const { id } = (await Effect.runPromise(
    save(shareInput({ kind: 'set', password: 'correct horse' }))
  )) ?? { id: '' }
  const { token } = await Effect.runPromise(
    resolve(id, { password: 'correct horse' })
  )
  await Effect.runPromise(
    save({
      ...shareInput({ kind: 'set', password: 'battery staple' }),
      id,
    })
  )

  expect(await failure(resolve(id, null, token))).toBe(ShareLocked)
})

test('an expired share or one whose author lost the editor role is not found', async () => {
  const { id } = (await Effect.runPromise(save())) ?? { id: '' }

  await db
    .update(members)
    .set({ role: 'viewer' })
    .where(eq(members.userId, userId))
  expect(await failure(resolve(id))).toBe(ShareNotFound)

  await db
    .update(members)
    .set({ role: 'editor' })
    .where(eq(members.userId, userId))
  await db.update(shares).set({ expiresAt: new Date(Date.now() - 1000) })
  expect(await failure(resolve(id))).toBe(ShareNotFound)
})
