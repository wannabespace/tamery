import type {
  Connection as ConnectionRow,
  ConnectionResource as ConnectionResourceRow,
} from '@tamery/api-contract/connections/schemas'
import { connectionSecrets } from '@tamery/connection/secrets'
import { SyncType } from '@tamery/shared/enums/sync-type'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Redacted, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { persistence } from '~/core/storage/database'
import type { SyncedRow } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

import type { ConnectionStringsCollection } from './connection-strings'

export type Connection = SyncedRow<typeof ConnectionRow>

const prepareConnectionToCloud = Effect.fn(function* prepareConnectionToCloud(
  collection: ConnectionStringsCollection,
  connection: Connection
) {
  if (connection.syncType === SyncType.CloudWithoutConnectionString) {
    return { ...connection, connectionString: null }
  }

  const connectionString = yield* collection.utils.decrypt(connection.id)
  return {
    ...connection,
    connectionString: connectionSecrets.forSync(
      Redacted.value(connectionString),
      connection.syncType
    ),
  }
})

export type ConnectionResource = SyncedRow<typeof ConnectionResourceRow>

export const createConnectionsCollection = (
  strings: ConnectionStringsCollection
) => {
  // WARN(contract): Only for a server-confirmed delete: a refused optimistic one rolls the row back and still needs its string.
  const forgetString = (id: string) => {
    if (strings.has(id)) {
      strings.delete(id)
    }
  }

  return createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Connection>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ConnectionEvents()))
        ).pipe(
          Stream.tap((message) =>
            Effect.sync(() => {
              if (message.type === 'delete') {
                forgetString(message.key)
              }
            })
          )
        ),
        getKey: (item) => item.id,
        id: 'connections',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) =>
              api.RemoveConnection({ id })
            ).pipe(Effect.tap(() => Effect.sync(() => forgetString(id)))),
          insert: (value) =>
            prepareConnectionToCloud(strings, value).pipe(
              Effect.andThen((connection) =>
                Effect.andThen(ApiClient, (api) =>
                  api.CreateConnection(connection)
                )
              )
            ),
          // WARN(security): The route goes only when changed: the server refuses one naming another member's machine, which would undo an unrelated edit.
          update: (_id, changes, row) =>
            prepareConnectionToCloud(strings, row).pipe(
              Effect.andThen(({ workspaceMachineId, ...connection }) =>
                Effect.andThen(ApiClient, (api) =>
                  api.UpdateConnection({
                    ...connection,
                    ...('workspaceMachineId' in changes && {
                      workspaceMachineId,
                    }),
                  })
                )
              )
            ),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncConnections(rows)).pipe(
            Effect.tap((messages) =>
              Effect.sync(() => {
                for (const message of messages) {
                  if (message.type === 'delete') {
                    forgetString(message.key)
                  }
                }
              })
            )
          ),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
}

export const createConnectionsResourcesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ConnectionResource>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ConnectionResourceEvents()))
        ),
        getKey: (item) => item.id,
        id: 'connections-resources',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) =>
              api.RemoveConnectionResource({ id })
            ),
          insert: (value) =>
            Effect.andThen(ApiClient, (api) =>
              api.CreateConnectionResource(value)
            ),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncConnectionResources(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
