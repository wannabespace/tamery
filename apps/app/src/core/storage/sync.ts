import type { SyncMessage } from '@tamery/shared/sync'
import { deleteCollectionRows, syncLoop } from '@tamery/shared/sync'
import { silently } from '@tamery/shared/utils'
import { NonRetriableError } from '@tanstack/offline-transactions'
import type { PendingMutation, SyncConfig } from '@tanstack/react-db'
import { BasicIndex } from '@tanstack/react-db'
import type { Schema, Stream, Types } from 'effect'
import { Deferred, Effect, Exit, PubSub, Result } from 'effect'

import { posthog } from '../analytics/posthog'
import type { AppServices } from '../runtime/runtime'
import { runtime } from '../runtime/runtime'
import { database } from './database'
import { ChangeNotSynced } from './errors'

// WARN(contract): Without `userId`: the server sets it, and rows the app inserts before syncing never have it.
export type SyncedRow<S extends Schema.Top> = Types.Mutable<
  Omit<S['Type'], 'userId'>
>

const versionKey = (key: string, updatedAt: Date) =>
  `${key}:${updatedAt.getTime()}`

const createSyncTracker = () => {
  const synced = new Set<string>()
  const changes = Effect.runSync(PubSub.unbounded<string>())

  return {
    awaitChange: (key: string, updatedAt: Date) => {
      const version = versionKey(key, updatedAt)
      return Effect.scoped(
        Effect.gen(function* awaitChange() {
          const subscription = yield* PubSub.subscribe(changes)
          if (!synced.has(version)) {
            yield* Effect.repeat(PubSub.take(subscription), {
              until: (changed) => changed === version,
            })
          }
        })
      ).pipe(
        Effect.timeoutOrElse({
          duration: '10 seconds',
          orElse: () => Effect.fail(new ChangeNotSynced()),
        })
      )
    },
    markSynced: (key: string, updatedAt: Date) => {
      const version = versionKey(key, updatedAt)
      synced.add(version)
      PubSub.publishUnsafe(changes, version)
    },
  }
}

// WARN(contract): Every persisted collection must pass this one version, or they reset each other's tables; bumping it wipes local data.
export const PERSISTED_SCHEMA_VERSION = 2

type ServerEffect<A> = Effect.Effect<A, unknown, AppServices>

interface ServerMutations<T> {
  delete?: (key: string) => ServerEffect<unknown>
  insert?: (value: T) => ServerEffect<T | undefined> | ServerEffect<void>
  update?: (
    key: string,
    changes: Partial<T>,
    row: T
  ) => ServerEffect<T | undefined> | ServerEffect<void>
}

export interface SyncCollectionConfig<T extends { updatedAt: Date }> {
  id: string
  getKey: (item: T) => string
  events: Stream.Stream<SyncMessage<T>, unknown, AppServices>
  sync: (
    rows: { id: string; updatedAt: Date }[]
  ) => ServerEffect<readonly SyncMessage<T>[]>
  mutations?: ServerMutations<T>
}

export const syncCollectionOptions = <T extends { updatedAt: Date }>(
  config: SyncCollectionConfig<T>
) => {
  const tracker = createSyncTracker()
  const firstSync = Deferred.makeUnsafe<undefined>()
  let writeSynced: ((items: readonly SyncMessage<T>[]) => void) | null = null
  let abortSync: (() => void) | null = null

  const sync: SyncConfig<T, string> = {
    sync: ({ begin, commit, write, collection, markReady }) => {
      let stopped = false

      const writeItem = (item: SyncMessage<T>) => {
        if (item.type === 'delete') {
          write({ key: item.key, type: 'delete' })
          return
        }
        // WARN(race): Always an upsert: `push` may already have written the row, and a differing `insert` throws DuplicateKeySyncError.
        write({ type: 'update', value: item.value })
        tracker.markSynced(config.getKey(item.value), item.value.updatedAt)
      }

      const writeItems = (items: readonly SyncMessage<T>[]) => {
        if (stopped) {
          return
        }

        begin()
        for (const item of items) {
          writeItem(item)
        }
        commit()
      }

      writeSynced = writeItems
      markReady()
      const fiber = runtime.runFork(
        syncLoop({
          collection,
          events: config.events,
          firstSync,
          getKey: config.getKey,
          isOnline: () => navigator.onLine,
          report: (failure) => posthog.captureException(failure),
          sync: config.sync,
          waitOnline: Effect.callback<undefined>((resume, signal) => {
            window.addEventListener(
              'online',
              () => resume(Effect.succeed(undefined)),
              { once: true, signal }
            )
          }),
          writeItems,
        }).pipe(
          Effect.catch(() =>
            Effect.sync(() => {
              stopped = true
            })
          )
        )
      )

      abortSync = () => {
        stopped = true
        fiber.interruptUnsafe()
        Deferred.doneUnsafe(firstSync, Exit.succeed(undefined))
      }

      return abortSync
    },
  }

  const serverMutation = <K extends keyof ServerMutations<T>>(type: K) =>
    Effect.suspend(() => {
      const send = config.mutations?.[type]
      return send
        ? Effect.succeed(send)
        : Effect.fail(
            new NonRetriableError(`${config.id} has no server ${type}`)
          )
    })

  return {
    autoIndex: 'eager' as const,
    defaultIndexType: BasicIndex,
    getKey: config.getKey,
    id: config.id,
    sync,
    utils: {
      abortSync: () => abortSync?.(),
      awaitChange: tracker.awaitChange,
      push: Effect.fn(function* push(mutation: PendingMutation<T>) {
        if (mutation.type === 'delete') {
          const remove = yield* serverMutation('delete')
          yield* remove(mutation.key)
          writeSynced?.([{ key: mutation.key, type: 'delete' }])
          return
        }

        // WARN(contract): Keep the server's `updatedAt`: the optimistic one makes the next catch-up resend this row.
        if (mutation.type === 'update') {
          const update = yield* serverMutation('update')
          const stored = yield* update(
            mutation.key,
            mutation.changes,
            mutation.modified
          )
          writeSynced?.([
            { type: 'update', value: stored ?? mutation.modified },
          ])
          return
        }

        // WARN(contract): A conflicting insert keeps the server's row, which may have another id.
        const insert = yield* serverMutation('insert')
        const stored = yield* insert(mutation.modified)
        writeSynced?.([{ type: 'update', value: stored ?? mutation.modified }])
      }),
      whenSynced: () => Effect.runPromise(Deferred.await(firstSync)),
    },
  }
}

export const clearDb = async () => {
  const result = await Effect.runPromise(
    Effect.tryPromise({
      catch: (error) => error,
      try: async () => {
        await database.execute('PRAGMA foreign_keys = OFF;')

        await deleteCollectionRows({
          all: (sql) => database.execute(sql) as Promise<{ name: string }[]>,
          run: (sql) => database.execute(sql),
        })

        await database.execute('PRAGMA foreign_keys = ON;')
        await database.execute('VACUUM;')
      },
    }).pipe(Effect.result)
  )

  if (Result.isFailure(result)) {
    posthog.captureException(result.failure)
    await silently(() => database.execute('PRAGMA foreign_keys = ON;'))
  }
}

if (import.meta.env.DEV) {
  // oxlint-disable-next-line consistent-function-scoping
  const getCollectionTableName = async (name: string) => {
    const collections = (await database.execute(
      'SELECT * FROM collection_registry'
    )) as {
      collection_id: string
      table_name: string
      schema_version: number
    }[]
    const matching = collections.filter((c) => c.collection_id === name)
    if (matching.length === 0) {
      return
    }

    const [latest] = matching.toSorted(
      (a, b) => b.schema_version - a.schema_version
    )
    return latest?.table_name
  }

  const showCollection = async (name: string) => {
    const tableName = await getCollectionTableName(name)
    if (!tableName) {
      return
    }

    const collection = (await database.execute(
      `SELECT * FROM ${tableName}`
    )) as {
      key: string
      metadata: unknown
      row_version: number
      value: string
    }[]

    // oxlint-disable-next-line no-console
    console.log(collection.map((c) => JSON.parse(c.value)))
  }

  // @ts-expect-error -- window is not typed
  window.showCollection = showCollection
}
