import { beforeEach, expect, mock, test } from 'bun:test'
import process from 'node:process'

import { SyncType } from '@tamery/shared/enums/sync-type'
import { Effect } from 'effect'

import { Db } from '~/platform/db'
import { CurrentSession } from '~/rpc/context'

const storedDefaults = () => ({
  connectionString: 'postgres://user:p@ss@host/default?sslmode=require',
  isPasswordExists: false,
  syncType: SyncType.Cloud,
})
let stored = storedDefaults()
beforeEach(() => {
  stored = storedDefaults()
})

const connection = () => ({
  connectionString: 'encrypted',
  isPasswordExists: stored.isPasswordExists,
  syncType: stored.syncType,
  workspaceId: 'workspace',
})
const db = {
  query: {
    connections: { findFirst: () => Effect.succeed(connection()) },
    connectionsResources: {
      findFirst: () =>
        Effect.succeed({ connection: connection(), name: 'other database' }),
    },
  },
}
mock.module('@tamery/db', () => ({ db, relations: {} }))
Object.assign(process.env, {
  DATABASE_URL: 'postgres://test@127.0.0.1:1/test',
  ENCRYPTION_SECRET: 'test-encryption-secret-of-32-chars',
  USER_KEY_SECRET: 'test-user-key-secret-of-32-chars',
})
const { resolveConnectionString } = await import('./proxy')
const { EncryptionKeys } = await import('~/modules/workspaces')

const BY_RESOURCE = { resourceId: 'resource' }

const resolve = (
  input:
    | { resourceId: string }
    | { connectionId: string; withUserId?: true } = BY_RESOURCE
) =>
  Effect.runPromise(
    resolveConnectionString(input).pipe(
      Effect.provideService(CurrentSession, { user: { id: 'user' } } as never),
      Effect.provideService(EncryptionKeys, {
        decrypt: () => Effect.succeed(stored.connectionString),
      } as never),
      Effect.provideService(Db, {
        ...db,
        transaction: (run: () => unknown) => run(),
      } as never)
    )
  )

test('resource resolution selects the resource database and preserves credentials and SSL', async () => {
  expect(await resolve()).toBe(
    'postgres://user:p@ss@host/other%20database?sslmode=require'
  )
})

test('connection resolution returns the stored string unchanged', async () => {
  expect(await resolve({ connectionId: 'connection' })).toBe(
    stored.connectionString
  )
})

test('a proxy that asks for the user gets it beside the string', async () => {
  expect(
    await resolve({ connectionId: 'connection', withUserId: true })
  ).toEqual({ connectionString: stored.connectionString, userId: 'user' })
})

test('refuses a connection synced without secrets whose password was stripped', async () => {
  stored.syncType = SyncType.CloudWithoutSecrets
  stored.isPasswordExists = true

  await expect(resolve()).rejects.toThrow('secrets or connection string')
})

test('refuses a connection synced without secrets whose SSL passphrase was stripped', async () => {
  stored.syncType = SyncType.CloudWithoutSecrets
  stored.connectionString =
    'mysql://user@host/default?sslkey=key&sslpassphrase='

  await expect(resolve()).rejects.toThrow('secrets or connection string')
})
