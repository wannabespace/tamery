import {
  connections,
  connectionsResources,
  members,
  shares,
  workspaces,
} from '@tamery/db/schema'
import { slugify } from '@tamery/shared/slugify'
import {
  isDefaultWorkspaceMetadata,
  MEMBER_MANAGER_ROLES,
  serializeWorkspaceMetadata,
} from '@tamery/shared/workspace'
import type { SQL } from 'drizzle-orm'
import { and, asc, eq, inArray, notInArray, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'
import { nanoid } from 'nanoid'

import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

import { EncryptionKeys } from './encryption-keys'
import { hasEditorRole, inEditableWorkspace, memberWorkspaces } from './scope'

const DEFAULT_WORKSPACE_NAME = 'Personal'

interface UserEvents<TPayload> {
  publish: (userId: string, payload: TPayload) => Promise<unknown>
}

const workspaceSlug = (name: string) =>
  `${slugify(name) || 'workspace'}-${nanoid(8)}`

const updatedAt =
  sql<Date>`greatest(${workspaces.updatedAt}, ${members.updatedAt})`.mapWith(
    workspaces.updatedAt
  )

const make = Effect.gen(function* makeWorkspaces() {
  const db = yield* Db
  const keys = yield* EncryptionKeys
  const background = yield* BackgroundWork

  const getDefaultId = (userId: string) =>
    db
      .select({ id: workspaces.id, metadata: workspaces.metadata })
      .from(members)
      .innerJoin(workspaces, eq(workspaces.id, members.workspaceId))
      .where(eq(members.userId, userId))
      .orderBy(asc(members.createdAt))
      .pipe(
        Effect.map(
          (rows) =>
            rows.find((row) => isDefaultWorkspaceMetadata(row.metadata))?.id ??
            null
        )
      )

  const createOwned = Effect.fn(function* createOwned(
    userId: string,
    values: { metadata?: string; name: string }
  ) {
    const [workspace] = yield* db
      .insert(workspaces)
      .values({ ...values, slug: workspaceSlug(values.name) })
      .returning()
    if (!workspace) {
      return yield* Effect.die(new Error('Failed to create workspace'))
    }
    yield* db
      .insert(members)
      .values({ role: 'owner', userId, workspaceId: workspace.id })
    yield* keys.create(workspace.id)
    return workspace
  })

  const memberIds = (workspaceId: string) =>
    db
      .select({ userId: members.userId })
      .from(members)
      .where(eq(members.workspaceId, workspaceId))
      .pipe(Effect.map((rows) => rows.map((row) => row.userId)))

  const publishToUsers = <TPayload extends object>(
    publisher: UserEvents<TPayload>,
    userIds: string[],
    payloads: TPayload[]
  ) =>
    background.fork(
      Effect.tryPromise(() =>
        Promise.all(
          userIds.flatMap((userId) =>
            payloads.map((payload) => publisher.publish(userId, payload))
          )
        )
      )
    )

  return {
    create: (userId: string, name: string) =>
      db
        .transaction(() => createOwned(userId, { name }))
        .pipe(
          Effect.map((workspace) => ({ ...workspace, role: 'owner' as const }))
        ),
    deleteSoleMemberWorkspaces: (userId: string) =>
      db.delete(workspaces).where(
        and(
          inArray(workspaces.id, memberWorkspaces(userId)),
          inArray(
            workspaces.id,
            db
              .select({ id: members.workspaceId })
              .from(members)
              .groupBy(members.workspaceId)
              .having(sql`count(*) = 1`)
          )
        )
      ),
    ensureDefault: Effect.fn(function* ensureDefault(userId: string) {
      const existingId = yield* getDefaultId(userId)
      if (existingId) {
        return existingId
      }
      return yield* db.transaction(() =>
        Effect.gen(function* createDefault() {
          // WARN(race): Re-checked under the lock: racing sign-in requests would each create a default workspace.
          yield* db.execute(
            sql`SELECT pg_advisory_xact_lock(hashtext(${userId}))`
          )
          const lockedId = yield* getDefaultId(userId)
          if (lockedId) {
            return lockedId
          }
          const workspace = yield* createOwned(userId, {
            metadata: serializeWorkspaceMetadata({ default: true }),
            name: DEFAULT_WORKSPACE_NAME,
          })
          return workspace.id
        })
      )
    }),
    getEditableResourceWorkspaceId: (userId: string, resourceId: string) =>
      db
        .select({ workspaceId: connections.workspaceId })
        .from(connectionsResources)
        .innerJoin(
          connections,
          eq(connections.id, connectionsResources.connectionId)
        )
        .where(
          and(
            eq(connectionsResources.id, resourceId),
            inEditableWorkspace(userId)(connections)
          )
        )
        .limit(1)
        .pipe(Effect.map(([row]) => row?.workspaceId ?? null)),
    getLastOwnedSharedName: (userId: string) =>
      db
        .select({ name: workspaces.name })
        .from(workspaces)
        .innerJoin(members, eq(members.workspaceId, workspaces.id))
        .where(
          inArray(
            workspaces.id,
            memberWorkspaces(userId, eq(members.role, 'owner'))
          )
        )
        .groupBy(workspaces.id, workspaces.name)
        .having(
          and(
            sql`count(*) > 1`,
            sql`count(*) filter (where ${members.role} = 'owner') = 1`
          )
        )
        .limit(1)
        .pipe(Effect.map(([row]) => row?.name ?? null)),
    isEditor: (userId: string, workspaceId: string) =>
      db
        .$count(
          members,
          and(
            eq(members.userId, userId),
            eq(members.workspaceId, workspaceId),
            hasEditorRole
          )
        )
        .pipe(Effect.map((count) => count > 0)),
    memberIds,
    publish: <TPayload extends object>(
      publisher: UserEvents<TPayload>,
      workspaceId: string,
      payload: TPayload
    ) =>
      memberIds(workspaceId).pipe(
        Effect.andThen((userIds) =>
          publishToUsers(publisher, userIds, [payload])
        )
      ),
    publishToUsers,
    rename: (userId: string, workspaceId: string, name: string) =>
      db
        .update(workspaces)
        .set({ name, slug: workspaceSlug(name) })
        .where(
          and(
            eq(workspaces.id, workspaceId),
            inArray(
              workspaces.id,
              db
                .select({ id: members.workspaceId })
                .from(members)
                .where(
                  and(
                    eq(members.userId, userId),
                    inArray(members.role, MEMBER_MANAGER_ROLES)
                  )
                )
            )
          )
        )
        .returning({ id: workspaces.id })
        .pipe(Effect.map((renamed) => renamed.length > 0)),
    revokeNonEditorShares: (workspaceId: string) =>
      db.delete(shares).where(
        and(
          inArray(
            shares.connectionResourceId,
            db
              .select({ id: connectionsResources.id })
              .from(connectionsResources)
              .innerJoin(
                connections,
                eq(connections.id, connectionsResources.connectionId)
              )
              .where(eq(connections.workspaceId, workspaceId))
          ),
          notInArray(
            shares.userId,
            db
              .select({ id: members.userId })
              .from(members)
              .where(and(eq(members.workspaceId, workspaceId), hasEditorRole))
          )
        )
      ),
    rows: (userId: string, filter?: SQL) =>
      db
        .select({
          createdAt: workspaces.createdAt,
          id: workspaces.id,
          logo: workspaces.logo,
          metadata: workspaces.metadata,
          name: workspaces.name,
          role: members.role,
          slug: workspaces.slug,
          updatedAt,
        })
        .from(workspaces)
        .innerJoin(members, eq(members.workspaceId, workspaces.id))
        .where(and(eq(members.userId, userId), filter)),
    versions: (userId: string) =>
      db
        .select({ id: workspaces.id, updatedAt })
        .from(workspaces)
        .innerJoin(members, eq(members.workspaceId, workspaces.id))
        .where(eq(members.userId, userId)),
  }
})

export class Workspaces extends Context.Service<
  Workspaces,
  Effect.Success<typeof make>
>()('workspaces/Workspaces') {
  static readonly layer = Layer.effect(this, make)
}
