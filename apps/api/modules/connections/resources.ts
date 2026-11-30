import { connections, connectionsResources } from '@tamery/db/schema'
import {
  ConnectionNotFound,
  ConnectionResourceNotFound,
} from '@tamery/shared/errors/connections'
import { and, eq, getColumns } from 'drizzle-orm'
import type { SelectedFields } from 'drizzle-orm/pg-core'
import { Context, Effect, Layer } from 'effect'

import { inMemberWorkspace, Workspaces } from '~/modules/workspaces'
import { idIn, syncDiff } from '~/orpc/lib/sync-diff'
import { Db } from '~/platform/db'

import { resourcesPublisher } from './publishers'

type Insert = typeof connectionsResources.$inferInsert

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

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt'>
    ) {
      const [connection] = yield* db
        .select({ workspaceId: connections.workspaceId })
        .from(connections)
        .where(
          and(
            eq(connections.id, input.connectionId),
            inMemberWorkspace(userId)(connections)
          )
        )
        .limit(1)
      if (!connection) {
        return yield* Effect.fail(new ConnectionNotFound())
      }
      const [inserted] = yield* db
        .insert(connectionsResources)
        .values(input)
        .onConflictDoNothing()
        .returning()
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
      yield* workspaces.publish(resourceEvents, connection.workspaceId, {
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
      const workspaceId = yield* db.transaction(() =>
        Effect.gen(function* removeLocked() {
          const locked = yield* workspaces.getEditableResourceWorkspaceId(
            userId,
            id
          )
          if (locked) {
            yield* db
              .delete(connectionsResources)
              .where(eq(connectionsResources.id, id))
          }
          return locked
        })
      )
      if (!workspaceId) {
        return
      }
      yield* workspaces.publish(resourceEvents, workspaceId, {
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
      const { resource, workspaceId } = yield* db.transaction(() =>
        Effect.gen(function* updateLocked() {
          const locked = yield* workspaces.getEditableResourceWorkspaceId(
            userId,
            id
          )
          if (!locked) {
            return yield* Effect.fail(new ConnectionResourceNotFound())
          }
          const [updated] = yield* db
            .update(connectionsResources)
            .set(changes)
            .where(eq(connectionsResources.id, id))
            .returning()
          return { resource: updated, workspaceId: locked }
        })
      )
      if (!resource) {
        return false
      }
      yield* workspaces.publish(resourceEvents, workspaceId, {
        type: 'update',
        value: resource,
      })
      return true
    }),
  }
})

export class ConnectionResources extends Context.Service<
  ConnectionResources,
  Effect.Success<typeof make>
>()('connections/ConnectionResources') {
  static readonly layer = Layer.effect(this, make)
}
