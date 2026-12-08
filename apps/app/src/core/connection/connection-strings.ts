import { connectionSecrets } from '@tamery/connection/secrets'
import { describeConnectionString } from '@tamery/connection/utils'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import type { PersistedCollectionUtils } from '@tanstack/db-sqlite-persistence-core'
import type { Collection } from '@tanstack/react-db'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import { Effect, Redacted } from 'effect'
import { toast } from 'sonner'

import type { Api } from '~/core/api/api'
import { ApiClient } from '~/core/api/api'
import { queryClient } from '~/core/api/query-client'
import { fullSignOut } from '~/core/auth/auth'
import { persistence } from '~/core/storage/database'
import { DeviceEncryption } from '~/core/storage/device-encryption'
import { PERSISTED_SCHEMA_VERSION } from '~/core/storage/sync'

import { ConnectionStringNotFound } from './errors'
import type { Connection, ConnectionResource } from './sync'

export type ConnectionString = ReturnType<typeof describeConnectionString> & {
  connectionId: string
  encrypted: string
  updatedAt: Date
}

export type ConnectionStringInput = Pick<
  ConnectionString,
  'connectionId' | 'updatedAt'
> & {
  connectionString: string
}

type SecretInput = Omit<ConnectionStringInput, 'connectionString'> & {
  connectionString: Redacted.Redacted<string>
}

type ConnectionStringEffect<A> = Effect.Effect<
  A,
  Error | Effect.Error<ReturnType<Api['ResolveConnection']>>,
  ApiClient | DeviceEncryption
>

type ResolvedConnection = Pick<
  Connection,
  'id' | 'isPasswordExists' | 'updatedAt'
>

// oxlint-disable-next-line typescript/consistent-type-definitions
type ConnectionStringsUtils = {
  decrypt: (
    connectionId: string
  ) => ConnectionStringEffect<Redacted.Redacted<string>>
  dropQueries: (connectionId: string) => void
  /** WARN(contract): `write` must store synchronously: callers check the stored record right before it. */
  prepareWrite: (data: SecretInput) => ConnectionStringEffect<{
    record: ConnectionString
    write: () => void
  }>
  resolve: (connection: ResolvedConnection) => ConnectionStringEffect<void>
}

export type ConnectionStringsCollection = Collection<
  ConnectionString,
  string,
  ConnectionStringsUtils & PersistedCollectionUtils
>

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
  return yield* encryption.decrypt(record.encrypted).pipe(
    Effect.tapErrorTag('DeviceKeyUnusable', () =>
      Effect.promise(async () => {
        await fullSignOut()
        toast.error('Your encryption key is invalid. Please, sign in again.', {
          id: 'encryption-key-invalid',
        })
      })
    )
  )
})

const prepareWrite = Effect.fn(function* prepareWrite(
  collection: ConnectionStringsCollection,
  data: SecretInput
) {
  const previous = collection.has(data.connectionId)
    ? yield* decrypt(collection, data.connectionId)
    : null
  const encryption = yield* DeviceEncryption
  const connectionString = Redacted.value(data.connectionString)
  const record = {
    ...describeConnectionString(connectionString),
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
    if (previous === null || Redacted.value(previous) !== connectionString) {
      collection.utils.dropQueries(data.connectionId)
    }
  }
  return { record, write }
})

const resolveOnce = Effect.fn(function* resolveOnce(
  collection: ConnectionStringsCollection,
  connection: ResolvedConnection
) {
  const local = collection.get(connection.id)
  // WARN(race): An equal stamp is this device's unsent edit or the server's version: an answer would overwrite the edit with an older string.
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

export const createConnectionStringsCollection = (
  resources: Collection<ConnectionResource>
): ConnectionStringsCollection => {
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
        dropQueries(connectionId) {
          void queryClient.resetQueries({
            predicate: ({ queryKey: [, id] }) =>
              id === connectionId ||
              (typeof id === 'string' &&
                resources.get(id)?.connectionId === connectionId),
          })
        },
        prepareWrite: (data) => prepareWrite(collection, data),
        resolve: (connection) =>
          resolveOnce(collection, connection).pipe(
            Effect.repeat({ until: (settled) => settled }),
            Effect.asVoid
          ),
      },
    })
  )

  return collection
}
