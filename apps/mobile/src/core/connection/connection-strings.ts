import { makeLocalStrings } from '@tamery/connection/local-strings'
import type {
  LocalString,
  LocalStringInput,
} from '@tamery/connection/local-strings'
import type { PersistedCollectionUtils } from '@tanstack/db-sqlite-persistence-core'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import type { Collection } from '@tanstack/react-db'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import { Effect } from 'effect'

import { ApiClient } from '../api/api'
import { expireSession } from '../auth/session'
import { queryClient } from '../query-client'
import { persistence } from '../storage/database'
import { DeviceEncryption } from '../storage/device-encryption'
import { PERSISTED_SCHEMA_VERSION } from '../storage/sync'
import type { Connection } from './sync'

export type ConnectionString = LocalString

const DEVICE_KEY_INVALID =
  'Your encryption key is invalid. Please sign in again.'

const CACHED_BY_CONNECTION = new Set(['relations', 'table'])

// WARN(race): Pages and relations are keyed by the connection row, not its string: after a new host or password they would serve the old server's rows.
const dropQueries = (connectionId: string) =>
  queryClient.resetQueries({
    predicate: ({ queryKey: [kind, id] }) =>
      id === connectionId && CACHED_BY_CONNECTION.has(String(kind)),
  })

const makeStrings = (collection: () => ConnectionStringsCollection) =>
  makeLocalStrings({
    decrypt: (encrypted) =>
      Effect.andThen(DeviceEncryption, (encryption) =>
        encryption.decrypt(encrypted)
      ).pipe(
        Effect.tapErrorTag('DeviceKeyUnusable', () =>
          Effect.sync(() => expireSession(DEVICE_KEY_INVALID))
        )
      ),
    encrypt: (connectionString) =>
      Effect.andThen(DeviceEncryption, (encryption) =>
        encryption.encrypt(connectionString)
      ),
    onChanged: (connectionId) => {
      void dropQueries(connectionId)
    },
    resolve: (payload) =>
      Effect.andThen(ApiClient, (api) => api.ResolveConnection(payload)),
    store: collection,
  })

type LocalStrings = ReturnType<typeof makeStrings>

// oxlint-disable-next-line typescript/consistent-type-definitions
type ConnectionStringsUtils = {
  decrypt: LocalStrings['decrypt']
  resolve: (
    connection: Pick<Connection, 'id' | 'isPasswordExists' | 'updatedAt'>
  ) => ReturnType<LocalStrings['resolve']>
  save: (
    data: LocalStringInput
  ) => Effect.Effect<
    void,
    Effect.Error<ReturnType<LocalStrings['prepareWrite']>>,
    Effect.Services<ReturnType<LocalStrings['prepareWrite']>>
  >
}

export type ConnectionStringsCollection = Collection<
  ConnectionString,
  string,
  ConnectionStringsUtils & PersistedCollectionUtils
>

export const createConnectionStringsCollection =
  (): ConnectionStringsCollection => {
    const strings = makeStrings(() => collection)
    const collection: ConnectionStringsCollection = createCollection(
      persistedCollectionOptions<
        ConnectionString,
        string,
        never,
        ConnectionStringsUtils
      >({
        autoIndex: 'eager',
        defaultIndexType: BasicIndex,
        gcTime: 0,
        getKey: (item) => item.connectionId,
        id: 'connection-strings',
        persistence,
        schemaVersion: PERSISTED_SCHEMA_VERSION,
        utils: {
          decrypt: strings.decrypt,
          resolve: strings.resolve,
          save: (data) =>
            Effect.map(strings.prepareWrite(data), ({ write }) => {
              write()
            }),
        },
      })
    )

    return collection
  }
