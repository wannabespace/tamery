import { connectionSecrets } from '@tamery/connection/secrets'
import { describeConnectionString } from '@tamery/connection/utils'
import type { PersistedCollectionUtils } from '@tanstack/db-sqlite-persistence-core'
import { persistedCollectionOptions } from '@tanstack/expo-db-sqlite-persistence'
import type { Collection } from '@tanstack/react-db'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import { Effect, Redacted } from 'effect'

import { ApiClient } from '../api/api'
import { expireSession } from '../auth/session'
import { queryClient } from '../query-client'
import { persistence } from '../storage/database'
import { DeviceEncryption } from '../storage/device-encryption'
import { PERSISTED_SCHEMA_VERSION } from '../storage/sync'
import { ConnectionStringNotFound } from './errors'
import type { Connection } from './sync'

export type ConnectionString = ReturnType<typeof describeConnectionString> & {
  connectionId: string
  encrypted: string
  updatedAt: Date
}

type ResolvedConnection = Pick<
  Connection,
  'id' | 'isPasswordExists' | 'updatedAt'
>

type ConnectionStringEffect<A> = Effect.Effect<
  A,
  Effect.Error<ReturnType<typeof decrypt>>,
  ApiClient | DeviceEncryption
>

// oxlint-disable-next-line typescript/consistent-type-definitions
type ConnectionStringsUtils = {
  decrypt: (
    connectionId: string
  ) => ConnectionStringEffect<Redacted.Redacted<string>>
  resolve: (connection: ResolvedConnection) => ConnectionStringEffect<void>
  save: (data: {
    connectionId: string
    connectionString: Redacted.Redacted<string>
    updatedAt: Date
  }) => ConnectionStringEffect<void>
}

export type ConnectionStringsCollection = Collection<
  ConnectionString,
  string,
  ConnectionStringsUtils & PersistedCollectionUtils
>

const DEVICE_KEY_INVALID =
  'Your encryption key is invalid. Please sign in again.'

const CACHED_BY_CONNECTION = new Set(['relations', 'table'])

// WARN(race): Pages and relations are keyed by the connection row, not its string: after a new host or password they would serve the old server's rows.
const dropQueries = (connectionId: string) =>
  queryClient.resetQueries({
    predicate: ({ queryKey: [kind, id] }) =>
      id === connectionId && CACHED_BY_CONNECTION.has(String(kind)),
  })

const decrypt = Effect.fn(function* decrypt(
  collection: ConnectionStringsCollection,
  connectionId: string
) {
  const record = collection.get(connectionId)

  if (!record) {
    const result = yield* Effect.andThen(ApiClient, (api) =>
      api.ResolveConnection({ id: connectionId })
    )

    if (result.status === 'modified') {
      return Redacted.make(result.connectionString)
    }

    return yield* new ConnectionStringNotFound({
      message: `No connection string found for connection "${connectionId}"`,
    })
  }

  const encryption = yield* DeviceEncryption
  return yield* encryption
    .decrypt(record.encrypted)
    .pipe(
      Effect.tapErrorTag('DeviceKeyUnusable', () =>
        Effect.sync(() => expireSession(DEVICE_KEY_INVALID))
      )
    )
})

const prepareWrite = Effect.fn(function* prepareWrite(
  collection: ConnectionStringsCollection,
  data: {
    connectionId: string
    connectionString: Redacted.Redacted<string>
    updatedAt: Date
  }
) {
  const previous = collection.has(data.connectionId)
    ? Redacted.value(yield* decrypt(collection, data.connectionId))
    : null
  const encryption = yield* DeviceEncryption
  const record = {
    ...describeConnectionString(Redacted.value(data.connectionString)),
    connectionId: data.connectionId,
    encrypted: yield* encryption.encrypt(data.connectionString),
    updatedAt: data.updatedAt,
  }
  const write = () => {
    if (collection.has(data.connectionId)) {
      collection.update(data.connectionId, (draft) => {
        Object.assign(draft, record)
      })
    } else {
      collection.insert(record)
    }
    if (previous !== Redacted.value(data.connectionString)) {
      void dropQueries(data.connectionId)
    }
  }
  return { record, write }
})

const resolveOnce = Effect.fn(function* resolveOnce(
  collection: ConnectionStringsCollection,
  connection: ResolvedConnection
) {
  const local = collection.get(connection.id)
  // WARN(race): An equal stamp is this device's own entry or the server's version: an answer would overwrite the entry with an older string.
  if (local?.updatedAt.getTime() === connection.updatedAt.getTime()) {
    return true
  }

  const result = yield* Effect.andThen(ApiClient, (api) =>
    api.ResolveConnection({
      id: connection.id,
      ...(local && { version: local.updatedAt }),
    })
  )

  if (result.status !== 'modified') {
    return true
  }

  const { write } = yield* prepareWrite(collection, {
    connectionId: connection.id,
    connectionString: Redacted.make(
      local
        ? connectionSecrets.restore(result.connectionString, {
            isPasswordExists: connection.isPasswordExists,
            local: Redacted.value(yield* decrypt(collection, connection.id)),
          })
        : result.connectionString
    ),
    updatedAt: result.updatedAt,
  })

  // WARN(race): A write landed while this waited and the answer may predate it: ask again.
  if (collection.get(connection.id)?.encrypted !== local?.encrypted) {
    return false
  }
  write()
  return true
})

export const createConnectionStringsCollection =
  (): ConnectionStringsCollection => {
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
          decrypt: (connectionId) => decrypt(collection, connectionId),
          resolve: (connection) =>
            resolveOnce(collection, connection).pipe(
              Effect.repeat({ until: (settled) => settled }),
              Effect.asVoid
            ),
          save: (data) =>
            Effect.map(prepareWrite(collection, data), ({ write }) => {
              write()
            }),
        },
      })
    )

    return collection
  }
