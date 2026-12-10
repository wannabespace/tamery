import { makeLocalStrings } from '@tamery/connection/local-strings'
import type {
  LocalString,
  LocalStringInput,
} from '@tamery/connection/local-strings'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import type { PersistedCollectionUtils } from '@tanstack/db-sqlite-persistence-core'
import type { Collection } from '@tanstack/react-db'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import { Effect } from 'effect'
import { toast } from 'sonner'

import { ApiClient } from '~/core/api/api'
import { queryClient } from '~/core/api/query-client'
import { fullSignOut } from '~/core/auth/auth'
import { persistence } from '~/core/storage/database'
import { DeviceEncryption } from '~/core/storage/device-encryption'
import { PERSISTED_SCHEMA_VERSION } from '~/core/storage/sync'

import type { Connection, ConnectionResource } from './sync'

export type ConnectionString = LocalString

export type ConnectionStringInput = Pick<
  ConnectionString,
  'connectionId' | 'updatedAt'
> & {
  connectionString: string
}

const makeStrings = (
  collection: () => ConnectionStringsCollection,
  resources: Collection<ConnectionResource>
) =>
  makeLocalStrings({
    decrypt: (encrypted) =>
      Effect.andThen(DeviceEncryption, (encryption) =>
        encryption.decrypt(encrypted)
      ).pipe(
        Effect.tapErrorTag('DeviceKeyUnusable', () =>
          Effect.promise(async () => {
            await fullSignOut()
            toast.error(
              'Your encryption key is invalid. Please, sign in again.',
              {
                id: 'encryption-key-invalid',
              }
            )
          })
        )
      ),
    encrypt: (connectionString) =>
      Effect.andThen(DeviceEncryption, (encryption) =>
        encryption.encrypt(connectionString)
      ),
    onChanged: (connectionId) => dropQueries(connectionId, resources),
    resolve: (payload) =>
      Effect.andThen(ApiClient, (api) => api.ResolveConnection(payload)),
    store: collection,
  })

type LocalStrings = ReturnType<typeof makeStrings>

type ResolvedConnection = Pick<
  Connection,
  'id' | 'isPasswordExists' | 'updatedAt'
>

// oxlint-disable-next-line typescript/consistent-type-definitions
type ConnectionStringsUtils = {
  decrypt: LocalStrings['decrypt']
  dropQueries: (connectionId: string) => void
  /** WARN(contract): `write` must store synchronously: callers check the stored record right before it. */
  prepareWrite: (
    data: LocalStringInput
  ) => ReturnType<LocalStrings['prepareWrite']>
  resolve: (
    connection: ResolvedConnection
  ) => ReturnType<LocalStrings['resolve']>
}

export type ConnectionStringsCollection = Collection<
  ConnectionString,
  string,
  ConnectionStringsUtils & PersistedCollectionUtils
>

const dropQueries = (
  connectionId: string,
  resources: Collection<ConnectionResource>
) => {
  void queryClient.resetQueries({
    predicate: ({ queryKey: [, id] }) =>
      id === connectionId ||
      (typeof id === 'string' &&
        resources.get(id)?.connectionId === connectionId),
  })
}

export const createConnectionStringsCollection = (
  resources: Collection<ConnectionResource>
): ConnectionStringsCollection => {
  const strings = makeStrings(() => collection, resources)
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
        dropQueries: (connectionId) => dropQueries(connectionId, resources),
        prepareWrite: strings.prepareWrite,
        resolve: strings.resolve,
      },
    })
  )

  return collection
}
