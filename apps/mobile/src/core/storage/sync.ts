import type { SyncConfig } from '@tanstack/react-db'
import { BasicIndex } from '@tanstack/react-db'
import { onlineManager } from '@tanstack/react-query'
import type { Schema, Types } from 'effect'
import { Deferred, Effect, Exit, Predicate, Schedule, Stream } from 'effect'
import { AppState } from 'react-native'

import { posthog } from '../analytics/posthog'
import type { ApiClient } from '../api/api'
import { whenOnline } from '../network/online'
import { runtime } from '../runtime'

// WARN(contract): Without `userId`: the server sets it, and a phone never inserts rows itself.
export type SyncedRow<S extends Schema.Top> = Types.Mutable<
  Omit<S['Type'], 'userId'>
>

// WARN(contract): Every persisted collection must pass this one version, or they reset each other's tables; bumping it wipes local data.
export const PERSISTED_SCHEMA_VERSION = 1

export type SyncMessage<T> =
  | { type: 'insert'; value: T }
  | { type: 'update'; value: T }
  | { type: 'delete'; key: string }

const RETRY = Schedule.min([
  Schedule.exponential('2 seconds'),
  Schedule.spaced('30 seconds'),
])
const RESUBSCRIBE = Schedule.spaced('1 second')

const foregrounded = Effect.callback<undefined>((resume) => {
  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') {
      resume(Effect.succeed(undefined))
    }
  })
  return Effect.sync(() => subscription.remove())
})

export interface SyncCollectionConfig<T extends { updatedAt: Date }> {
  id: string
  getKey: (item: T) => string
  events: Stream.Stream<SyncMessage<T>, unknown, ApiClient>
  sync: (
    rows: { id: string; updatedAt: Date }[]
  ) => Effect.Effect<readonly SyncMessage<T>[], unknown, ApiClient>
  onUnauthorized: () => void
}

export const syncCollectionOptions = <T extends { updatedAt: Date }>(
  config: SyncCollectionConfig<T>
) => {
  const firstSync = Deferred.makeUnsafe<undefined>()
  let abortSync: (() => void) | null = null

  const sync: SyncConfig<T, string> = {
    sync: ({ begin, commit, write, collection, markReady }) => {
      let stopped = false

      const writeItems = (items: readonly SyncMessage<T>[]) => {
        if (stopped) {
          return
        }
        begin()
        for (const item of items) {
          if (item.type === 'delete') {
            write({ key: item.key, type: 'delete' })
          } else {
            // WARN(race): Always an upsert: a differing `insert` of a known key throws DuplicateKeySyncError.
            write({ type: 'update', value: item.value })
          }
        }
        commit()
      }

      const subscribe = Effect.suspend(() => {
        let buffered: SyncMessage<T>[] | null = []
        const catchUp = Effect.tryPromise({
          catch: (error) => error,
          try: () => collection.toArrayWhenReady(),
        }).pipe(
          // WARN(race): Server versions of the synced layer, never visible rows.
          Effect.andThen(() =>
            config.sync(
              [...collection._state.syncedData.values()].map((item) => ({
                id: config.getKey(item),
                updatedAt: item.updatedAt,
              }))
            )
          ),
          Effect.andThen((messages) => Effect.sync(() => writeItems(messages))),
          Effect.ensuring(
            Effect.andThen(
              Effect.sync(() => {
                writeItems(buffered ?? [])
                buffered = null
              }),
              Deferred.succeed(firstSync, undefined)
            )
          )
        )
        const events = Stream.runForEach(config.events, (item) =>
          Effect.sync(() => {
            if (buffered) {
              buffered.push(item)
            } else {
              writeItems([item])
            }
          })
        )
        return Effect.all([catchUp, events], {
          concurrency: 'unbounded',
          discard: true,
        })
      })

      const online = Effect.suspend(() =>
        onlineManager.isOnline()
          ? Effect.void
          : Effect.andThen(Deferred.succeed(firstSync, undefined), whenOnline)
      )

      markReady()
      // WARN(engine): iOS suspends sockets silently, so every return to the foreground restarts the subscription and catches up.
      const fiber = runtime.runFork(
        online.pipe(
          Effect.andThen(subscribe),
          Effect.raceFirst(foregrounded),
          // WARN(engine): A throw from a TanStack DB write is a defect, which `retry` skips: fail it, or one bad batch ends sync for good.
          Effect.catchDefect((defect) => Effect.fail(defect)),
          Effect.tapError((failure) =>
            Effect.sync(() => {
              if (Predicate.isTagged(failure, 'Unauthorized')) {
                config.onUnauthorized()
              } else if (onlineManager.isOnline()) {
                posthog.captureException(failure)
              }
            })
          ),
          Effect.retry({
            schedule: RETRY,
            while: (failure) => !Predicate.isTagged(failure, 'Unauthorized'),
          }),
          Effect.repeat(RESUBSCRIBE),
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

  return {
    autoIndex: 'eager' as const,
    defaultIndexType: BasicIndex,
    getKey: config.getKey,
    id: config.id,
    sync,
    utils: {
      abortSync: () => abortSync?.(),
      whenSynced: () => Effect.runPromise(Deferred.await(firstSync)),
    },
  }
}
