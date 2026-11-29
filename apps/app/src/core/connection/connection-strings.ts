import { connectionSecrets } from '@tamery/connection/secrets'
import { describeConnectionString } from '@tamery/connection/utils'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import type { PersistedCollectionUtils } from '@tanstack/db-sqlite-persistence-core'
import type { Collection } from '@tanstack/react-db'
import { BasicIndex, createCollection } from '@tanstack/react-db'
import { Cause, Effect, Exit, Redacted } from 'effect'
import { toast } from 'sonner'

import { api } from '~/lib/api'
import { fullSignOut } from '~/lib/auth'
import { persistence } from '~/lib/database'
import { DeviceEncryption } from '~/lib/device-encryption'
import { queryClient } from '~/lib/query-client'
import { runtime } from '~/lib/runtime'
import { PERSISTED_SCHEMA_VERSION } from '~/lib/sync'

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

type ResolvedConnection = Pick<
  Connection,
  'id' | 'isPasswordExists' | 'updatedAt'
>

// oxlint-disable-next-line typescript/consistent-type-definitions
type ConnectionStringsUtils = {
  decrypt: (connectionId: string) => Promise<string>
  dropQueries: (connectionId: string) => void
  /** WARN: `write` must store synchronously: callers check the stored record right before it. */
  prepareWrite: (data: ConnectionStringInput) => Promise<{
    record: ConnectionString
    write: () => void
  }>
  resolve: (
    connection: ResolvedConnection,
    signal: AbortSignal
  ) => Promise<void>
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
    const result = yield* api.connections.resolve({ id: connectionId })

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
    // WARN: Compare the strings, not `updatedAt`: a rename saves the same string under a new one.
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
  // WARN: An equal stamp is this device's unsent edit or the server's version: an answer would overwrite the edit with an older string.
  if (local?.updatedAt.getTime() === connection.updatedAt.getTime()) {
    return true
  }

  const result = yield* api.connections.resolve({
    id: connection.id,
    version: local?.updatedAt,
  })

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

  // WARN: A write landed while this waited and the answer may predate it: ask again.
  if (collection.get(connection.id)?.encrypted !== local?.encrypted) {
    return false
  }
  write()
  return true
})

export const connectionStrings = { decrypt, prepareWrite }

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
        decrypt: (connectionId) =>
          runtime.runPromise(
            decrypt(collection, connectionId).pipe(
              Effect.map((connectionString) => Redacted.value(connectionString))
            )
          ),
        dropQueries(connectionId) {
          void queryClient.resetQueries({
            predicate: ({ queryKey: [, id] }) =>
              id === connectionId ||
              (typeof id === 'string' &&
                resources.get(id)?.connectionId === connectionId),
          })
        },
        prepareWrite: (data) =>
          runtime.runPromise(
            prepareWrite(collection, {
              ...data,
              connectionString: Redacted.make(data.connectionString),
            })
          ),
        resolve: async (connection, signal) => {
          const exit = await runtime.runPromiseExit(
            resolveOnce(collection, connection).pipe(
              Effect.repeat({ until: (settled) => settled })
            ),
            { signal }
          )
          // WARN: A disposed effect interrupts its resolve: that settles quietly, as an aborted resolve always has.
          if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
            throw Cause.squash(exit.cause)
          }
        },
      },
    })
  )

  return collection
}
