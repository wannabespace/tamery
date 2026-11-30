import { beforeEach, expect, test } from 'bun:test'
import process from 'node:process'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ConnectionNotFound,
  ConnectionResourceNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { eq } from 'drizzle-orm'
import { Cause, Effect, Exit, Layer, ManagedRuntime } from 'effect'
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
await admin.end()

const { db } = await import('@tamery/db')
const { connections, connectionsResources, members, users, workspaces } =
  await import('@tamery/db/schema')
const { migrate } = await import('drizzle-orm/node-postgres/migrator')

const published: { payload: unknown; userId: string }[] = []
const publisher = {
  publish: (userId: string, payload: unknown) => {
    published.push({ payload, userId })
    return Promise.resolve()
  },
}

const { EncryptionKeys, workspacesLayer } = await import('~/modules/workspaces')
const { BackgroundWork } = await import('~/platform/background')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
const { Connections } = await import('./connections')
const { ConnectionResources } = await import('./resources')
const runtime = ManagedRuntime.make(
  Layer.mergeAll(Connections.layer, ConnectionResources.layer).pipe(
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(Layer.mergeAll(BackgroundWork.layer, Db.layer)),
    Layer.provide(Layer.succeed(Publisher, (() => publisher) as never))
  )
)
const service = await runtime.runPromise(Connections)
const resources = await runtime.runPromise(ConnectionResources)
const keys = await runtime.runPromise(EncryptionKeys)
const run = Effect.runPromise

await migrate(db, {
  migrationsFolder: new URL(
    '../../../../packages/db/migrations',
    import.meta.url
  ).pathname,
})

const createUser = async () => {
  const id = v7()
  const email = `${id}@tamery.test`
  await db
    .insert(users)
    .values({ email, id, name: email, normalizedEmail: email })
  return id
}

const createWorkspace = async (
  roles: Record<string, 'owner' | 'editor' | 'viewer'>
) => {
  const [workspace] = await db
    .insert(workspaces)
    .values({ name: 'Team', slug: `team-${v7()}` })
    .returning({ id: workspaces.id })
  if (!workspace) {
    throw new Error('workspace not created')
  }
  await db.insert(members).values(
    Object.entries(roles).map(([userId, role]) => ({
      role,
      userId,
      workspaceId: workspace.id,
    }))
  )
  await run(keys.create(workspace.id))
  return workspace.id
}

const stored = async (id: string) => {
  const [row] = await db
    .select({
      connectionString: connections.connectionString,
      workspaceId: connections.workspaceId,
    })
    .from(connections)
    .where(eq(connections.id, id))
  if (!row?.connectionString) {
    return null
  }
  return run(
    keys.decrypt({
      encryptedText: row.connectionString,
      workspaceId: row.workspaceId,
    })
  )
}

let owner = ''

beforeEach(async () => {
  published.length = 0
  await db.execute('TRUNCATE users, workspaces CASCADE')
  owner = await createUser()
})

const create = (workspaceId: string | null = null) =>
  run(
    service.create(owner, {
      connectionString: 'postgres://user:secret@host/db',
      id: v7(),
      isPasswordExists: true,
      name: 'db',
      syncType: SyncType.Cloud,
      type: ConnectionType.Postgres,
      workspaceId,
    })
  )

test('a connection string is stored under its workspace key and kept by an edit that does not change it', async () => {
  const connection = await create()
  if (!connection) {
    throw new Error('connection not created')
  }
  expect(await stored(connection.id)).toBe('postgres://user:secret@host/db')

  await run(service.update(owner, { id: connection.id, name: 'renamed' }))
  expect(await stored(connection.id)).toBe('postgres://user:secret@host/db')

  await run(
    service.update(owner, {
      connectionString: 'postgres://user:other@host/db',
      id: connection.id,
    })
  )
  expect(await stored(connection.id)).toBe('postgres://user:other@host/db')
})

test('a move re-encrypts under the target key and syncs only who gained or lost the row', async () => {
  const both = await createUser()
  const sourceOnly = await createUser()
  const targetOnly = await createUser()
  const source = await createWorkspace({
    [both]: 'viewer',
    [owner]: 'owner',
    [sourceOnly]: 'viewer',
  })
  const target = await createWorkspace({
    [both]: 'viewer',
    [owner]: 'editor',
    [targetOnly]: 'viewer',
  })
  const connection = await create(source)
  if (!connection) {
    throw new Error('connection not created')
  }
  published.length = 0

  await run(service.move(owner, { id: connection.id, workspaceId: target }))

  expect(await stored(connection.id)).toBe('postgres://user:secret@host/db')
  expect(
    published
      .filter(({ payload }) => (payload as { type: string }).type === 'delete')
      .map(({ userId }) => userId)
  ).toEqual([sourceOnly])
  expect(
    published
      .filter(({ payload }) => (payload as { type: string }).type === 'insert')
      .map(({ userId }) => userId)
      .toSorted()
  ).toEqual([both, owner, targetOnly].toSorted())
})

test('a connection moves only between workspaces its user can edit', async () => {
  const viewerOf = await createWorkspace({ [owner]: 'viewer' })
  const connection = await create()
  if (!connection) {
    throw new Error('connection not created')
  }

  await expect(
    run(service.move(owner, { id: connection.id, workspaceId: viewerOf }))
  ).rejects.toMatchObject({
    message: new NotWorkspaceEditor('move').message,
  })
  await expect(
    run(service.move(owner, { id: v7(), workspaceId: viewerOf }))
  ).rejects.toBeInstanceOf(ConnectionNotFound)
  expect(await stored(connection.id)).toBe('postgres://user:secret@host/db')
})

test('a viewer cannot add or remove a connection', async () => {
  const other = await createUser()
  const workspaceId = await createWorkspace({ [other]: 'owner' })
  await db
    .insert(members)
    .values({ role: 'viewer', userId: owner, workspaceId })

  await expect(create(workspaceId)).rejects.toMatchObject({
    message: new NotWorkspaceEditor('add').message,
  })
  const [shared] = await db
    .insert(connections)
    .values({
      isPasswordExists: false,
      name: 'shared',
      syncType: SyncType.CloudWithoutConnectionString,
      type: ConnectionType.Postgres,
      userId: other,
      workspaceId,
    })
    .returning({ id: connections.id })
  if (!shared) {
    throw new Error('connection not created')
  }
  await expect(run(service.remove(owner, shared.id))).rejects.toMatchObject({
    message: new NotWorkspaceEditor('remove').message,
  })
})

const createResource = async (connectionId: string) => {
  const resource = await run(
    resources.create(owner, { connectionId, id: v7(), name: 'app' })
  )
  if (!resource) {
    throw new Error('resource not created')
  }
  return resource.id
}

const resourceName = async (id: string) => {
  const [row] = await db
    .select({ name: connectionsResources.name })
    .from(connectionsResources)
    .where(eq(connectionsResources.id, id))
  return row?.name
}

const writeDuringMove = async <A, E>(
  connectionId: string,
  workspaceId: string,
  write: Effect.Effect<A, E>
) => {
  const mover = new Client({ connectionString: DATABASE_URL })
  await mover.connect()
  await mover.query('BEGIN')
  await mover.query('UPDATE connections SET workspace_id = $1 WHERE id = $2', [
    workspaceId,
    connectionId,
  ])
  const written = Effect.runPromiseExit(write)
  await Bun.sleep(200)
  await mover.query('COMMIT')
  await mover.end()
  return written
}

test('a resource write waiting on a move lands in the target when its user edits both workspaces', async () => {
  const targetOnly = await createUser()
  const source = await createWorkspace({ [owner]: 'owner' })
  const target = await createWorkspace({
    [owner]: 'editor',
    [targetOnly]: 'viewer',
  })
  const connection = await create(source)
  if (!connection) {
    throw new Error('connection not created')
  }
  const id = await createResource(connection.id)
  published.length = 0

  const exit = await writeDuringMove(
    connection.id,
    target,
    resources.update(owner, { id, name: 'renamed' })
  )

  expect(Exit.isSuccess(exit)).toBe(true)
  expect(await resourceName(id)).toBe('renamed')
  expect(published.map(({ userId }) => userId).toSorted()).toEqual(
    [owner, targetOnly].toSorted()
  )
})

test.each([
  {
    label: 'an update',
    write: (id: string) => resources.update(owner, { id, name: 'renamed' }),
  },
  { label: 'a remove', write: (id: string) => resources.remove(owner, id) },
])(
  '$label waiting on a move to a workspace its user cannot edit changes nothing',
  async ({ write }) => {
    const other = await createUser()
    const source = await createWorkspace({ [owner]: 'owner' })
    const target = await createWorkspace({
      [other]: 'owner',
      [owner]: 'viewer',
    })
    const connection = await create(source)
    if (!connection) {
      throw new Error('connection not created')
    }
    const id = await createResource(connection.id)

    const exit = await writeDuringMove(connection.id, target, write(id))

    expect(
      Exit.isSuccess(exit) ||
        Cause.squash(exit.cause) instanceof ConnectionResourceNotFound
    ).toBe(true)
    expect(await resourceName(id)).toBe('app')
  }
)
