import { Effect, Redacted } from 'effect'

import { ConnectionStringNotFound } from './errors/errors'
import { connectionSecrets } from './secrets'
import { describeConnectionString } from './utils'

export type ConnectionString = ReturnType<typeof describeConnectionString> & {
  connectionId: string
  encrypted: string
  updatedAt: Date
}

export interface LocalStringInput {
  connectionId: string
  connectionString: Redacted.Redacted<string>
  updatedAt: Date
}

type ResolveAnswer =
  | { status: 'no-connection-string' | 'not-found' | 'unchanged' }
  | { connectionString: string; status: 'modified'; updatedAt: Date }

interface LocalStringStore {
  get: (connectionId: string) => ConnectionString | undefined
  has: (connectionId: string) => boolean
  insert: (record: ConnectionString) => unknown
  update: (
    connectionId: string,
    change: (draft: ConnectionString) => void
  ) => unknown
}

export const makeLocalStrings = <DE, DR, EE, ER, RE, RR>(options: {
  decrypt: (
    encrypted: string
  ) => Effect.Effect<Redacted.Redacted<string>, DE, DR>
  encrypt: (
    connectionString: Redacted.Redacted<string>
  ) => Effect.Effect<string, EE, ER>
  onChanged: (connectionId: string) => void
  resolve: (payload: {
    id: string
    version?: Date
  }) => Effect.Effect<ResolveAnswer, RE, RR>
  store: () => LocalStringStore
}) => {
  const decrypt = Effect.fn(function* decrypt(connectionId: string) {
    const record = options.store().get(connectionId)
    if (record) {
      return yield* options.decrypt(record.encrypted)
    }
    const result = yield* options.resolve({ id: connectionId })
    if (result.status === 'modified') {
      return Redacted.make(result.connectionString)
    }
    return yield* new ConnectionStringNotFound({
      message: `No connection string found for connection "${connectionId}"`,
    })
  })

  const prepareWrite = Effect.fn(function* prepareWrite(
    data: LocalStringInput
  ) {
    const store = options.store()
    const previous = store.has(data.connectionId)
      ? Redacted.value(yield* decrypt(data.connectionId))
      : null
    const connectionString = Redacted.value(data.connectionString)
    const record: ConnectionString = {
      ...describeConnectionString(connectionString),
      connectionId: data.connectionId,
      encrypted: yield* options.encrypt(data.connectionString),
      updatedAt: data.updatedAt,
    }
    const write = () => {
      if (store.has(data.connectionId)) {
        store.update(data.connectionId, (draft) => {
          Object.assign(draft, record)
        })
      } else {
        store.insert(record)
      }
      if (previous !== connectionString) {
        options.onChanged(data.connectionId)
      }
    }
    return { record, write }
  })

  const resolveOnce = Effect.fn(function* resolveOnce(connection: {
    id: string
    isPasswordExists: boolean
    updatedAt: Date
  }) {
    const store = options.store()
    const local = store.get(connection.id)
    // WARN(race): An equal stamp is this device's unsent edit or the server's version: an answer would overwrite the edit with an older string.
    if (local?.updatedAt.getTime() === connection.updatedAt.getTime()) {
      return true
    }

    const result = yield* options.resolve({
      id: connection.id,
      ...(local && { version: local.updatedAt }),
    })
    if (result.status !== 'modified') {
      return true
    }

    const { write } = yield* prepareWrite({
      connectionId: connection.id,
      connectionString: Redacted.make(
        local
          ? connectionSecrets.restore(result.connectionString, {
              isPasswordExists: connection.isPasswordExists,
              local: Redacted.value(yield* decrypt(connection.id)),
            })
          : result.connectionString
      ),
      updatedAt: result.updatedAt,
    })

    // WARN(race): A write landed while this waited and the answer may predate it: ask again.
    if (store.get(connection.id)?.encrypted !== local?.encrypted) {
      return false
    }
    write()
    return true
  })

  return {
    decrypt,
    prepareWrite,
    resolve: (connection: Parameters<typeof resolveOnce>[0]) =>
      resolveOnce(connection).pipe(
        Effect.repeat({ until: (settled) => settled }),
        Effect.asVoid
      ),
  }
}
