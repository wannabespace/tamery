import { connections, connectionsResources } from '@tamery/db/schema'
import { and, eq, getColumns } from 'drizzle-orm'
import type { SelectedFields } from 'drizzle-orm/pg-core'
import { Context, Effect, Layer } from 'effect'

import { inEditableWorkspace, inMemberWorkspace } from '~/lib/workspace'
import { idIn, syncDiff } from '~/orpc/lib/sync'
import type { Query } from '~/platform/db'
import { Db } from '~/platform/db'

import { ConnectionNotFound, ConnectionResourceNotFound } from './errors'
import { publishToWorkspace } from './publish'
import { resourcesPublisher } from './publishers'

type Insert = typeof connectionsResources.$inferInsert

const userResources = <TSelection extends SelectedFields>(
  query: Query,
  fields: TSelection
) =>
  query
    .select(fields)
    .from(connectionsResources)
    .innerJoin(
      connections,
      eq(connectionsResources.connectionId, connections.id)
    )

const make = Effect.gen(function* makeConnectionResources() {
  const db = yield* Db

  const getEditableWorkspaceId = (userId: string, resourceId: string) =>
    db
      .use((query) =>
        userResources(query, { workspaceId: connections.workspaceId })
          .where(
            and(
              eq(connectionsResources.id, resourceId),
              inEditableWorkspace(userId)(connections)
            )
          )
          .limit(1)
      )
      .pipe(Effect.map(([row]) => row?.workspaceId ?? null))

  return {
    create: Effect.fn(function* create(
      userId: string,
      input: Omit<Insert, 'updatedAt'>
    ) {
      const [connection] = yield* db.use((query) =>
        query
          .select({ workspaceId: connections.workspaceId })
          .from(connections)
          .where(
            and(
              eq(connections.id, input.connectionId),
              inMemberWorkspace(userId)(connections)
            )
          )
          .limit(1)
      )
      if (!connection) {
        return yield* new ConnectionNotFound()
      }
      const [inserted] = yield* db.use((query) =>
        query
          .insert(connectionsResources)
          .values(input)
          .onConflictDoNothing()
          .returning()
      )
      if (!inserted) {
        return yield* db.use((query) =>
          query.query.connectionsResources.findFirst({
            where: {
              connectionId: { eq: input.connectionId },
              ...(input.name === null || input.name === undefined
                ? { id: { eq: input.id } }
                : { name: { eq: input.name } }),
            },
          })
        )
      }
      yield* publishToWorkspace(resourcesPublisher, connection.workspaceId, {
        type: 'insert',
        value: inserted,
      })
      return inserted
    }),
    list: (userId: string) =>
      db.use((query) =>
        query.query.connectionsResources.findMany({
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
        })
      ),
    remove: Effect.fn(function* remove(userId: string, id: string) {
      const workspaceId = yield* getEditableWorkspaceId(userId, id)
      if (!workspaceId) {
        return
      }
      yield* db.use((query) =>
        query
          .delete(connectionsResources)
          .where(eq(connectionsResources.id, id))
      )
      yield* publishToWorkspace(resourcesPublisher, workspaceId, {
        key: id,
        type: 'delete',
      })
    }),
    requireMember: Effect.fn(function* requireMember(
      userId: string,
      id: string
    ) {
      const resource = yield* db.use((query) =>
        query.query.connectionsResources.findFirst({
          columns: { id: true },
          where: {
            connection: { RAW: inMemberWorkspace(userId) },
            id: { eq: id },
          },
        })
      )
      if (!resource) {
        return yield* new ConnectionResourceNotFound()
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
                  userResources(query, getColumns(connectionsResources)).where(
                    and(owned, idIn(connectionsResources.id, ids))
                  )
                )
              ),
            versions: () =>
              Effect.runPromise(
                db.use((query) =>
                  userResources(query, {
                    id: connectionsResources.id,
                    updatedAt: connectionsResources.updatedAt,
                  }).where(owned)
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
        Omit<Insert, 'connectionId' | 'createdAt' | 'id' | 'updatedAt'>
      > & { id: string }
    ) {
      const { id, ...changes } = input
      const workspaceId = yield* getEditableWorkspaceId(userId, id)
      if (!workspaceId) {
        return yield* new ConnectionResourceNotFound()
      }
      const [resource] = yield* db.use((query) =>
        query
          .update(connectionsResources)
          .set(changes)
          .where(eq(connectionsResources.id, id))
          .returning()
      )
      if (!resource) {
        return false
      }
      yield* publishToWorkspace(resourcesPublisher, workspaceId, {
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
