import { beforeEach, expect, test } from 'bun:test'

import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { SyncType } from '@tamery/shared/enums/sync-type'
import {
  ConnectionNotFound,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { eq } from 'drizzle-orm'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db } = await import('@tamery/db')
const { connections, members, users, workspaces } =
  await import('@tamery/db/schema')

const published: { payload: unknown; userId: string }[] = []
const publisher = {
  publish: (userId: string, payload: unknown) =>
    Effect.sync(() => {
      published.push({ payload, userId })
    }),
}

const { EncryptionKeys, workspacesLayer } = await import('~/modules/workspaces')
const { BackgroundWork } = await import('~/platform/background')
const { Db } = await import('~/platform/db')
const { Publisher } = await import('~/platform/publisher')
const { Connections } = await import('./connections')
const runtime = ManagedRuntime.make(
  Connections.layer.pipe(
    Layer.provideMerge(workspacesLayer),
    Layer.provideMerge(Layer.mergeAll(BackgroundWork.layer, Db.layer)),
    Layer.provide(Layer.succeed(Publisher, (() => publisher) as never))
  )
)
const service = await runtime.runPromise(Connections)
const keys = await runtime.runPromise(EncryptionKeys)
const run = Effect.runPromise

const createUser = async () => {
  const id = SecureRandom.uuidV7Unsafe()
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
    .values({ name: 'Team', slug: `team-${SecureRandom.uuidV7Unsafe()}` })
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
      id: SecureRandom.uuidV7Unsafe(),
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
    message: NotWorkspaceEditor.of('move').message,
  })
  await expect(
    run(
      service.move(owner, {
        id: SecureRandom.uuidV7Unsafe(),
        workspaceId: viewerOf,
      })
    )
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
    message: NotWorkspaceEditor.of('add').message,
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
    message: NotWorkspaceEditor.of('remove').message,
  })
})
