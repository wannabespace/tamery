import { connections, connectionsResources, members } from '@tamery/db/schema'
import {
  ConnectionNotFound,
  ConnectionResourceNotFound,
} from '@tamery/shared/errors/connections'
import type { SQL } from 'drizzle-orm'
import { and, eq, getColumns, inArray } from 'drizzle-orm'
import type { SelectedFields } from 'drizzle-orm/pg-core'
import { QueryBuilder } from 'drizzle-orm/pg-core'
import { Context, Effect, Layer } from 'effect'

import { inMemberWorkspace, Workspaces } from '~/modules/workspaces'
import { hasEditorRole } from '~/modules/workspaces/scope'
import { idIn, syncDiff } from '~/orpc/lib/sync-diff'
import { Db } from '~/platform/db'

import { resourcesPublisher } from './publishers'

type Insert = typeof connectionsResources.$inferInsert

const resourceConnection = (id: string) =>
  inArray(
    connections.id,
    new QueryBuilder()
      .select({ id: connectionsResources.connectionId })
      .from(connectionsResources)
      .where(eq(connectionsResources.id, id))
  )

const userResources = <TSelection extends SelectedFields>(
  db: Db['Service'],
  fields: TSelection
) =>
  db
    .select(fields)
    .from(connectionsResources)
    .innerJoin(
      connections,
      eq(connectionsResources.connectionId, connections.id)
    )

const make = Effect.gen(function* makeConnectionResources() {
  const db = yield* Db
  const resourceEvents = yield* resourcesPublisher
  const workspaces = yield* Workspaces

  const underConnectionLock = <A, E, R>(
    userId: string,
    connection: SQL,
    role: SQL | undefined,
    write: Effect.Effect<A, E, R>
  ) =>
    db.transaction(() =>
      Effect.gen(function* checkAndWrite() {
        // WARN: Locks the connection like Connections.move and checks the role in a later statement: a role filter in the locking query drops a row a move updated while it waited.
        const [locked] = yield* db
          .select({ workspaceId: connections.workspaceId })
          .from(connections)
          .where(connection)
          .for('update')
        if (
          !locked ||
          !(yield* db.$count(
            members,
            and(
              eq(members.userId, userId),
              eq(members.workspaceId, locked.workspaceId),
              role
            )
          ))
        ) {
          return null
        }
        return { value: yield* write, workspaceId: locked.workspaceId }
      })
    )

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt'>
    ) {
      // WARN: Any member, not only an editor: a viewer stores the databases it discovers on the connection.
      const created = yield* underConnectionLock(
        userId,
        eq(connections.id, input.connectionId),
        undefined,
        db
          .insert(connectionsResources)
          .values(input)
          .onConflictDoNothing()
          .returning()
      )
      if (!created) {
        return yield* Effect.fail(new ConnectionNotFound())
      }
      const [inserted] = created.value
      if (!inserted) {
        return yield* db.query.connectionsResources.findFirst({
          where: {
            connectionId: { eq: input.connectionId },
            ...(input.name === null || input.name === undefined
              ? { id: { eq: input.id } }
              : { name: { eq: input.name } }),
          },
        })
      }
      yield* workspaces.publish(resourceEvents, created.workspaceId, {
        type: 'insert',
        value: inserted,
      })
      return inserted
    }),
    list: (userId: string) =>
      db.query.connectionsResources.findMany({
        columns: {
          connectionId: true,
          createdAt: true,
          id: true,
          name: true,
          updatedAt: true,
        },
        orderBy: {
          createdAt: 'desc',
        },
        where: {
          connection: { RAW: inMemberWorkspace(userId) },
        },
      }),
    remove: Effect.fn(function* remove(userId: string, id: string) {
      const removed = yield* underConnectionLock(
        userId,
        resourceConnection(id),
        hasEditorRole,
        db.delete(connectionsResources).where(eq(connectionsResources.id, id))
      )
      if (!removed) {
        return
      }
      yield* workspaces.publish(resourceEvents, removed.workspaceId, {
        key: id,
        type: 'delete',
      })
    }),
    requireMember: Effect.fn(function* requireMember(
      userId: string,
      id: string
    ) {
      const resource = yield* db.query.connectionsResources.findFirst({
        columns: { id: true },
        where: {
          connection: { RAW: inMemberWorkspace(userId) },
          id: { eq: id },
        },
      })
      if (!resource) {
        return yield* Effect.fail(new ConnectionResourceNotFound())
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
            userResources(db, getColumns(connectionsResources)).where(
              and(owned, idIn(connectionsResources.id, ids))
            ),
          versions: userResources(db, {
            id: connectionsResources.id,
            updatedAt: connectionsResources.updatedAt,
          }).where(owned),
        },
      })
      return [
        ...updatedItems.map((value) => ({ type: 'update' as const, value })),
        ...newItems.map((value) => ({ type: 'insert' as const, value })),
        ...missingIds.map((key) => ({ key, type: 'delete' as const })),
      ]
    }),
    update: Effect.fn(function* update(
      userId: string,
      input: Partial<
        Omit<Insert, 'connectionId' | 'createdAt' | 'id' | 'updatedAt'>
      > & { id: string }
    ) {
      const { id, ...changes } = input
      const updated = yield* underConnectionLock(
        userId,
        resourceConnection(id),
        hasEditorRole,
        db
          .update(connectionsResources)
          .set(changes)
          .where(eq(connectionsResources.id, id))
          .returning()
      )
      const [resource] = updated?.value ?? []
      if (!(updated && resource)) {
        return yield* Effect.fail(new ConnectionResourceNotFound())
      }
      yield* workspaces.publish(resourceEvents, updated.workspaceId, {
        type: 'update',
        value: resource,
      })
    }),
  }
})

export class ConnectionResources extends Context.Service<
  ConnectionResources,
  Effect.Success<typeof make>
>()('connections/ConnectionResources') {
  static readonly layer = Layer.effect(this, make)
}
