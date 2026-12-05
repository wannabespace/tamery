import { beforeEach, expect, test } from 'bun:test'

import { eq } from 'drizzle-orm'
import { Effect, Layer, ManagedRuntime } from 'effect'
import { SecureRandom } from 'effect/crypto'

import '~/test-database'

const { db } = await import('@tamery/db')
const { members, users, workspaceEncryptionKeys, workspaces } =
  await import('@tamery/db/schema')
const { EncryptionKeys } = await import('./encryption-keys')
const { Workspaces } = await import('./workspaces')
const { BackgroundWork } = await import('~/platform/background')
const { Db } = await import('~/platform/db')
const service = await ManagedRuntime.make(
  Workspaces.layer.pipe(
    Layer.provide(EncryptionKeys.layer),
    Layer.provide(Layer.mergeAll(BackgroundWork.layer, Db.layer))
  )
).runPromise(Workspaces)
const run = Effect.runPromise

beforeEach(async () => {
  await db.execute('TRUNCATE users, workspaces CASCADE')
})

const createUser = async () => {
  const id = SecureRandom.uuidV7Unsafe()
  const email = `${id}@tamery.test`
  await db
    .insert(users)
    .values({ email, id, name: email, normalizedEmail: email })
  return id
}

const join = (
  workspaceId: string,
  userId: string,
  role: 'owner' | 'admin' | 'editor' | 'viewer'
) => db.insert(members).values({ role, userId, workspaceId })

test('racing sign-ins create one default workspace with its owner and key', async () => {
  const userId = await createUser()

  const ids = await Promise.all(
    Array.from({ length: 5 }, () => run(service.ensureDefault(userId)))
  )

  expect(new Set(ids).size).toBe(1)
  const [id] = ids
  expect(await db.$count(workspaces)).toBe(1)
  expect(
    await db
      .select()
      .from(members)
      .where(eq(members.workspaceId, id ?? ''))
  ).toMatchObject([{ role: 'owner', userId }])
  expect(
    await db.$count(
      workspaceEncryptionKeys,
      eq(workspaceEncryptionKeys.workspaceId, id ?? '')
    )
  ).toBe(1)
})

test('the only owner of a shared workspace is named; a second owner frees them', async () => {
  const [owner, member] = await Promise.all([createUser(), createUser()])
  const workspace = await run(service.create(owner, 'Team'))
  await join(workspace.id, member, 'editor')

  expect(await run(service.getLastOwnedSharedName(owner))).toBe('Team')

  await db
    .update(members)
    .set({ role: 'owner' })
    .where(eq(members.userId, member))

  expect(await run(service.getLastOwnedSharedName(owner))).toBeNull()
})

test('deleting an account removes only the workspaces nobody else is in', async () => {
  const [userId, other] = await Promise.all([createUser(), createUser()])
  await run(service.create(userId, 'Alone'))
  const shared = await run(service.create(userId, 'Shared'))
  await join(shared.id, other, 'viewer')

  await run(service.deleteSoleMemberWorkspaces(userId))

  expect(await db.select({ id: workspaces.id }).from(workspaces)).toEqual([
    { id: shared.id },
  ])
})
