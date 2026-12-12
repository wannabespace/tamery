import {
  connections,
  connectionsResources,
  machines as machinesTable,
  members,
} from '@tamery/db/schema'
import { decrypt, encrypt } from '@tamery/shared/crypto/node'
import {
  ConnectionNotFound,
  NotMachineOwner,
  NotWorkspaceEditor,
} from '@tamery/shared/errors/connections'
import { machineIdSchema } from '@tamery/shared/machine'
import { EDITOR_ROLES } from '@tamery/shared/workspace'
import type { SQL } from 'drizzle-orm'
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { Machines } from '~/modules/machines/machines'
import {
  EncryptionKeys,
  inEditableWorkspace,
  inMemberWorkspace,
  Workspaces,
} from '~/modules/workspaces'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'
import { idIn, syncDiff } from '~/rpc/sync-diff'

import { encryptConnectionString } from './connection-string'
import {
  connectionsPublisher,
  publishToUsers,
  resourcesPublisher,
  syncedColumns,
} from './publishers'

type Insert = typeof connections.$inferInsert

const make = Effect.gen(function* makeConnections() {
  const background = yield* BackgroundWork
  const db = yield* Db
  const connectionEvents = yield* connectionsPublisher
  const resourceEvents = yield* resourcesPublisher
  const keys = yield* EncryptionKeys
  const machines = yield* Machines
  const workspaces = yield* Workspaces

  const publishToWorkspace = (
    workspaceId: string,
    change: Parameters<typeof connectionEvents.publish>[1]
  ) =>
    Effect.andThen(workspaces.memberIds(workspaceId), (userIds) =>
      publishToUsers(connectionEvents, userIds, [change])
    )

  const clearRoutes = Effect.fn(function* clearRoutes(where: SQL | undefined) {
    const cleared = yield* db
      .update(connections)
      .set({ workspaceMachineId: null })
      .where(where)
      .returning(syncedColumns)
    yield* Effect.forEach(
      cleared,
      (connection) =>
        publishToWorkspace(connection.workspaceId, {
          type: 'update',
          value: connection,
        }),
      { discard: true }
    )
  })

  const publish = Effect.fn(function* publish({
    type,
    userIds,
    where,
  }: {
    type: 'insert' | 'delete'
    userIds: string[]
    where: SQL
  }) {
    const rows = yield* db.select(syncedColumns).from(connections).where(where)
    const resources = yield* db
      .select()
      .from(connectionsResources)
      .where(
        idIn(
          connectionsResources.connectionId,
          rows.map((row) => row.id)
        )
      )
    yield* publishToUsers(
      connectionEvents,
      userIds,
      rows.map((row) =>
        type === 'insert' ? { type, value: row } : { key: row.id, type }
      )
    )
    yield* publishToUsers(
      resourceEvents,
      userIds,
      resources.map((resource) =>
        type === 'insert'
          ? { type, value: resource }
          : { key: resource.id, type }
      )
    )
  })

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt' | 'userId' | 'workspaceId'> & {
        id: string
        workspaceId?: string | null
      }
    ) {
      const requested = input.workspaceId
      if (requested && !(yield* workspaces.isEditor(userId, requested))) {
        return yield* Effect.fail(NotWorkspaceEditor.of('add'))
      }
      const workspaceId = requested ?? (yield* workspaces.ensureDefault(userId))
      const [inserted] = yield* db.transaction(() =>
        Effect.gen(function* insert() {
          const secret = yield* keys.getLocked(workspaceId)
          return yield* db
            .insert(connections)
            .values({
              ...input,
              connectionString: encryptConnectionString({
                connectionString: input.connectionString,
                secret,
                syncType: input.syncType,
              }),
              userId,
              workspaceId,
            })
            .onConflictDoNothing()
            .returning(syncedColumns)
        })
      )
      if (inserted) {
        yield* publishToWorkspace(workspaceId, {
          type: 'insert',
          value: inserted,
        })
      }
      return inserted
    }),
    // WARN(race): Uninterruptible past the commit: a disconnect there would skip revoking non-editor shares in the target workspace.
    move: Effect.fn(function* move(
      userId: string,
      input: { id: string; workspaceId: string }
    ) {
      const where = eq(connections.id, input.id)
      const fromWorkspaceId = yield* db.transaction(() =>
        Effect.gen(function* reencrypt() {
          // WARN(race): Locked until the re-encrypted string lands, or a racing edit or move writes under the old key.
          const [found] = yield* db
            .select({
              connectionString: connections.connectionString,
              workspaceId: connections.workspaceId,
            })
            .from(connections)
            .where(and(where, inEditableWorkspace(userId)(connections)))
            .for('update')
          if (!found) {
            return yield* Effect.fail(new ConnectionNotFound())
          }
          if (found.workspaceId === input.workspaceId) {
            return null
          }
          if (!(yield* workspaces.isEditor(userId, input.workspaceId))) {
            return yield* Effect.fail(NotWorkspaceEditor.of('move'))
          }
          const from = yield* keys.getLocked(found.workspaceId)
          const to = yield* keys.getLocked(input.workspaceId)
          yield* db
            .update(connections)
            .set({
              connectionString:
                found.connectionString &&
                encrypt({
                  secret: to,
                  text: decrypt({
                    encryptedText: found.connectionString,
                    secret: from,
                  }),
                }),
              workspaceId: input.workspaceId,
              workspaceMachineId: null,
            })
            .where(where)
          return found.workspaceId
        }).pipe(Effect.interruptible)
      )
      if (!fromWorkspaceId) {
        return
      }
      yield* background.finish(
        Effect.gen(function* announce() {
          const [sourceMembers, targetMembers] = yield* Effect.all(
            [
              workspaces.memberIds(fromWorkspaceId),
              workspaces.memberIds(input.workspaceId),
              workspaces.revokeNonEditorShares(input.workspaceId),
            ],
            { concurrency: 'unbounded' }
          )
          // WARN(contract): A member of both gets only the insert: a delete would wipe the secrets their device keeps.
          yield* Effect.all(
            [
              publish({
                type: 'delete',
                userIds: sourceMembers.filter(
                  (id) => !targetMembers.includes(id)
                ),
                where,
              }),
              // WARN(race): Scoped to the target: a later move may already have taken the row on.
              publish({
                type: 'insert',
                userIds: targetMembers,
                where: sql`${where} and ${eq(connections.workspaceId, input.workspaceId)}`,
              }),
            ],
            { concurrency: 'unbounded' }
          )
        })
      )
    }, Effect.uninterruptible),
    publish,
    remove: Effect.fn(function* remove(userId: string, id: string) {
      const where = eq(connections.id, id)
      const [removed] = yield* db
        .delete(connections)
        .where(and(where, inEditableWorkspace(userId)(connections)))
        .returning({ workspaceId: connections.workspaceId })
      if (removed) {
        yield* publishToWorkspace(removed.workspaceId, {
          key: id,
          type: 'delete',
        })
        return
      }
      if (
        yield* db.$count(
          connections,
          and(where, inMemberWorkspace(userId)(connections))
        )
      ) {
        return yield* Effect.fail(NotWorkspaceEditor.of('remove'))
      }
      yield* connectionEvents.publish(userId, { key: id, type: 'delete' })
    }),
    resolve: Effect.fn(function* resolve(
      userId: string,
      input: { id: string; version?: Date }
    ) {
      const connection = yield* db.query.connections.findFirst({
        columns: {
          connectionString: true,
          isPasswordExists: true,
          updatedAt: true,
          workspaceId: true,
        },
        where: {
          RAW: inMemberWorkspace(userId),
          id: { eq: input.id },
        },
      })
      if (!connection) {
        return { status: 'not-found' as const }
      }
      if (input.version?.getTime() === connection.updatedAt.getTime()) {
        return { status: 'unchanged' as const }
      }
      if (!connection.connectionString) {
        return { status: 'no-connection-string' as const }
      }
      return {
        connectionString: yield* keys.decrypt({
          encryptedText: connection.connectionString,
          workspaceId: connection.workspaceId,
        }),
        isPasswordExists: connection.isPasswordExists,
        status: 'modified' as const,
        updatedAt: connection.updatedAt,
      }
    }),
    sync: Effect.fn(function* sync(
      userId: string,
      input: readonly { id: string; updatedAt: Date }[]
    ) {
      const owned = inMemberWorkspace(userId)(connections)
      const { updatedItems, newItems, missingIds } = yield* syncDiff({
        input,
        queries: {
          rows: (ids) =>
            db
              .select(syncedColumns)
              .from(connections)
              .where(and(owned, idIn(connections.id, ids))),
          versions: db
            .select({
              id: connections.id,
              updatedAt: connections.updatedAt,
            })
            .from(connections)
            .where(owned),
        },
      })
      return [
        ...updatedItems.map((value) => ({ type: 'update' as const, value })),
        ...newItems.map((value) => ({ type: 'insert' as const, value })),
        ...missingIds.map((key) => ({ key, type: 'delete' as const })),
      ]
    }),
    clearWorkspaceMachine: (machineId: string) =>
      clearRoutes(eq(connections.workspaceMachineId, machineId)),
    /** WARN(security): After any membership change, so a route never outlives its owner's right to edit the workspace. */
    clearStaleRoutes: (workspaceId: string) =>
      clearRoutes(
        and(
          eq(connections.workspaceId, workspaceId),
          inArray(
            connections.workspaceMachineId,
            db
              .select({ id: machinesTable.id })
              .from(machinesTable)
              .where(
                notInArray(
                  machinesTable.userId,
                  db
                    .select({ id: members.userId })
                    .from(members)
                    .where(
                      and(
                        eq(members.workspaceId, workspaceId),
                        inArray(members.role, EDITOR_ROLES)
                      )
                    )
                )
              )
          )
        )
      ),
    update: Effect.fn(function* update(
      userId: string,
      input: Partial<
        Omit<
          Insert,
          'createdAt' | 'syncType' | 'updatedAt' | 'userId' | 'workspaceId'
        >
      > & { id: string }
    ) {
      const { id, ...changes } = input
      const routesTo = changes.workspaceMachineId ?? null
      // WARN(security): Only a machine's owner routes teammates through it; anyone who can edit may stop it.
      if (
        routesTo &&
        !(yield* machines.canRunOn(userId, machineIdSchema.parse(routesTo)))
      ) {
        return yield* new NotMachineOwner()
      }
      const [connection] = yield* db.transaction(() =>
        Effect.gen(function* write() {
          // WARN(race): Locked until the write lands, or a racing move leaves this string under the old workspace's key.
          const [found] = yield* db
            .select()
            .from(connections)
            .where(
              and(
                eq(connections.id, id),
                inEditableWorkspace(userId)(connections)
              )
            )
            .for('update')
          if (!found) {
            return yield* Effect.fail(new ConnectionNotFound())
          }
          // WARN(security): Never over another editor's machine, or teammates connected to it would run through the caller's unasked.
          if (
            routesTo &&
            found.workspaceMachineId &&
            found.workspaceMachineId !== routesTo &&
            !(yield* machines.canRunOn(
              userId,
              machineIdSchema.parse(found.workspaceMachineId)
            ))
          ) {
            return yield* new NotMachineOwner()
          }
          const secret = yield* keys.getLocked(found.workspaceId)
          const connectionString =
            changes.connectionString ??
            (found.connectionString &&
              decrypt({ encryptedText: found.connectionString, secret }))
          return yield* db
            .update(connections)
            .set({
              ...changes,
              connectionString: encryptConnectionString({
                connectionString,
                secret,
                syncType: found.syncType,
              }),
            })
            .where(eq(connections.id, id))
            .returning(syncedColumns)
        })
      )
      if (!connection) {
        return yield* Effect.fail(new ConnectionNotFound())
      }
      yield* publishToWorkspace(connection.workspaceId, {
        type: 'update',
        value: connection,
      })
      return connection
    }),
  }
})

export class Connections extends Context.Service<
  Connections,
  Effect.Success<typeof make>
>()('connections/Connections') {
  static readonly layer = Layer.effect(this, make).pipe(
    Layer.provide(Machines.layer)
  )
}
