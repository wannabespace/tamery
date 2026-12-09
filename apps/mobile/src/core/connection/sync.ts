import type {
  Connection as ConnectionRow,
  ConnectionResource as ConnectionResourceRow,
} from '@tamery/api-contract/connections/schemas'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '../api/api'
import { persistence } from '../storage/database'
import type { SyncedRow } from '../storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '../storage/sync'
import type { ConnectionStringsCollection } from './connection-strings'

export type Connection = SyncedRow<typeof ConnectionRow>

export type ConnectionResource = SyncedRow<typeof ConnectionResourceRow>

export const createConnectionsCollection = (
  strings: ConnectionStringsCollection,
  onUnauthorized: () => void
) => {
  // WARN(contract): A server-confirmed delete wipes the local string, or a later connection could never reuse that id's secrets safely.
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
        onUnauthorized,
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

export const createConnectionsResourcesCollection = (
  onUnauthorized: () => void
) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<ConnectionResource>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.ConnectionResourceEvents()))
        ),
        getKey: (item) => item.id,
        id: 'connections-resources',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncConnectionResources(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
