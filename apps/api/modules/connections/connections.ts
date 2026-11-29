import { connections, connectionsResources } from '@tamery/db/schema'
import { decrypt, encrypt } from '@tamery/shared/crypto-node'
import type { SQL } from 'drizzle-orm'
import { and, desc, eq, isNotNull, sql } from 'drizzle-orm'
import { Context, Effect, Layer } from 'effect'

import { workspaceEncryptionKey } from '~/lib/encryption-key'
import {
  ensureDefaultWorkspace,
  inEditableWorkspace,
  inMemberWorkspace,
  isWorkspaceEditor,
  revokeNonEditorShares,
  workspaceMemberIds,
} from '~/lib/workspace'
import { idIn, syncDiff } from '~/orpc/lib/sync'
import { Db } from '~/platform/db'

import { encryptConnectionString } from './connection-string'
import {
  ConnectionNotFound,
  ConnectionStringUndecryptable,
  NotWorkspaceEditor,
} from './errors'
import { publishToUsers, publishToWorkspace } from './publish'
import {
  connectionsPublisher,
  resourcesPublisher,
  syncedColumns,
} from './publishers'

type Insert = typeof connections.$inferInsert

const make = Effect.gen(function* makeConnections() {
  const db = yield* Db

  const decryptString = Effect.fn(function* decryptString(
    encryptedText: string,
    workspaceId: string
  ) {
    const secret = yield* db.use((query) =>
      workspaceEncryptionKey.get(workspaceId, query)
    )
    return decrypt({ encryptedText, secret })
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
    const rows = yield* db.use((query) =>
      query.select(syncedColumns).from(connections).where(where)
    )
    const resources = yield* db.use((query) =>
      query
        .select()
        .from(connectionsResources)
        .where(
          idIn(
            connectionsResources.connectionId,
            rows.map((row) => row.id)
          )
        )
    )
    yield* Effect.all(
      [
        publishToUsers(
          connectionsPublisher,
          userIds,
          rows.map((row) =>
            type === 'insert' ? { type, value: row } : { key: row.id, type }
          )
        ),
        publishToUsers(
          resourcesPublisher,
          userIds,
          resources.map((resource) =>
            type === 'insert'
              ? { type, value: resource }
              : { key: resource.id, type }
          )
        ),
      ],
      { concurrency: 'unbounded' }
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
      if (
        requested &&
        !(yield* Effect.promise(() => isWorkspaceEditor(userId, requested)))
      ) {
        return yield* new NotWorkspaceEditor({ action: 'add' })
      }
      const workspaceId =
        requested ??
        (yield* Effect.promise(() => ensureDefaultWorkspace(userId)))
      const [inserted] = yield* db.transaction(
        Effect.gen(function* insert() {
          const secret = yield* db.use((query) =>
            workspaceEncryptionKey.getLocked(query, workspaceId)
          )
          return yield* db.use((query) =>
            query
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
          )
        })
      )
      if (inserted) {
        yield* publishToWorkspace(connectionsPublisher, workspaceId, {
          type: 'insert',
          value: inserted,
        })
      }
      return inserted
    }),
    list: Effect.fn(function* list(userId: string) {
      const rows = yield* db.use((query) =>
        query
          .select({
            connectionString: connections.connectionString,
            createdAt: connections.createdAt,
            id: connections.id,
            isPasswordExists: connections.isPasswordExists,
            name: connections.name,
            type: connections.type,
            updatedAt: connections.updatedAt,
            workspaceId: connections.workspaceId,
          })
          .from(connections)
          .where(
            and(
              inMemberWorkspace(userId)(connections),
              isNotNull(connections.connectionString)
            )
          )
          .orderBy(desc(connections.createdAt))
      )
      return yield* Effect.all(
        rows.map(({ connectionString, workspaceId, ...connection }) =>
          // oxlint-disable-next-line typescript/no-non-null-assertion -- isNotNull in where
          decryptString(connectionString!, workspaceId).pipe(
            Effect.map((decrypted) => ({
              ...connection,
              connectionString: decrypted,
            })),
            Effect.catchDefect(() =>
              Effect.fail(new ConnectionStringUndecryptable())
            )
          )
        ),
        { concurrency: 'unbounded' }
      )
    }),
    move: Effect.fn(function* move(
      userId: string,
      input: { id: string; workspaceId: string }
    ) {
      const where = eq(connections.id, input.id)
      const fromWorkspaceId = yield* db.transaction(
        Effect.gen(function* reencrypt() {
          // WARN: Locked until the re-encrypted string lands, or a racing edit or move writes under the old key.
          const [found] = yield* db.use((query) =>
            query
              .select({
                connectionString: connections.connectionString,
                workspaceId: connections.workspaceId,
              })
              .from(connections)
              .where(and(where, inEditableWorkspace(userId)(connections)))
              .for('update')
          )
          if (!found) {
            return yield* new ConnectionNotFound()
          }
          if (found.workspaceId === input.workspaceId) {
            return null
          }
          if (
            !(yield* Effect.promise(() =>
              isWorkspaceEditor(userId, input.workspaceId)
            ))
          ) {
            return yield* new NotWorkspaceEditor({ action: 'move' })
          }
          const from = yield* db.use((query) =>
            workspaceEncryptionKey.getLocked(query, found.workspaceId)
          )
          const to = yield* db.use((query) =>
            workspaceEncryptionKey.getLocked(query, input.workspaceId)
          )
          yield* db.use((query) =>
            query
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
              })
              .where(where)
          )
          return found.workspaceId
        })
      )
      if (!fromWorkspaceId) {
        return
      }
      const [sourceMembers, targetMembers] = yield* Effect.promise(() =>
        Promise.all([
          workspaceMemberIds(fromWorkspaceId),
          workspaceMemberIds(input.workspaceId),
          revokeNonEditorShares(input.workspaceId),
        ])
      )
      // WARN: A member of both gets only the insert: a delete would wipe the secrets their device keeps.
      yield* Effect.all(
        [
          publish({
            type: 'delete',
            userIds: sourceMembers.filter((id) => !targetMembers.includes(id)),
            where,
          }),
          // WARN: Scoped to the target: a later move may already have taken the row on.
          publish({
            type: 'insert',
            userIds: targetMembers,
            where: sql`${where} and ${eq(connections.workspaceId, input.workspaceId)}`,
          }),
        ],
        { concurrency: 'unbounded' }
      )
    }),
    publish,
    remove: Effect.fn(function* remove(userId: string, id: string) {
      const where = eq(connections.id, id)
      const [removed] = yield* db.use((query) =>
        query
          .delete(connections)
          .where(and(where, inEditableWorkspace(userId)(connections)))
          .returning({ workspaceId: connections.workspaceId })
      )
      if (removed) {
        yield* publishToWorkspace(connectionsPublisher, removed.workspaceId, {
          key: id,
          type: 'delete',
        })
        return
      }
      if (
        yield* db.use((query) =>
          query.$count(
            connections,
            and(where, inMemberWorkspace(userId)(connections))
          )
        )
      ) {
        return yield* new NotWorkspaceEditor({ action: 'remove' })
      }
      yield* Effect.sync(() => {
        connectionsPublisher.publish(userId, { key: id, type: 'delete' })
      })
    }),
    resolve: Effect.fn(function* resolve(
      userId: string,
      input: { id: string; version?: Date }
    ) {
      const connection = yield* db.use((query) =>
        query.query.connections.findFirst({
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
      )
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
        connectionString: yield* decryptString(
          connection.connectionString,
          connection.workspaceId
        ),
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
      const { updatedItems, newItems, missingIds } = yield* Effect.promise(() =>
        syncDiff({
          input: [...input],
          queries: {
            rows: (ids) =>
              Effect.runPromise(
                db.use((query) =>
                  query
                    .select(syncedColumns)
                    .from(connections)
                    .where(and(owned, idIn(connections.id, ids)))
                )
              ),
            versions: () =>
              Effect.runPromise(
                db.use((query) =>
                  query
                    .select({
                      id: connections.id,
                      updatedAt: connections.updatedAt,
                    })
                    .from(connections)
                    .where(owned)
                )
              ),
          },
        })
      )
      return [
        ...updatedItems.map((value) => ({ type: 'update' as const, value })),
        ...newItems.map((value) => ({ type: 'insert' as const, value })),
        ...missingIds.map((key) => ({ key, type: 'delete' as const })),
      ]
    }),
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
      const [connection] = yield* db.transaction(
        Effect.gen(function* write() {
          // WARN: Locked until the write lands, or a racing move leaves this string under the old workspace's key.
          const [found] = yield* db.use((query) =>
            query
              .select()
              .from(connections)
              .where(
                and(
                  eq(connections.id, id),
                  inEditableWorkspace(userId)(connections)
                )
              )
              .for('update')
          )
          if (!found) {
            return yield* new ConnectionNotFound()
          }
          const secret = yield* db.use((query) =>
            workspaceEncryptionKey.getLocked(query, found.workspaceId)
          )
          const connectionString =
            changes.connectionString ??
            (found.connectionString &&
              decrypt({ encryptedText: found.connectionString, secret }))
          return yield* db.use((query) =>
            query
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
          )
        })
      )
      if (!connection) {
        return yield* new ConnectionNotFound()
      }
      yield* publishToWorkspace(connectionsPublisher, connection.workspaceId, {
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
  static readonly layer = Layer.effect(this, make)
}
