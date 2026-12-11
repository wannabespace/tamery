import type { SyncMessage } from '@tamery/shared/sync'
import { syncLoop } from '@tamery/shared/sync'
import type { SyncAppliedReceipt, SyncConfig } from '@tanstack/react-db'
import { BasicIndex } from '@tanstack/react-db'
import { onlineManager } from '@tanstack/react-query'
import type { Schema, Stream, Types } from 'effect'
import { Deferred, Effect, Exit } from 'effect'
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
  onCaughtUp?: () => void
}

const whenVisible = (receipt: SyncAppliedReceipt) =>
  receipt === true ? Effect.void : Effect.promise(() => receipt)

export const syncCollectionOptions = <T extends { updatedAt: Date }>(
  config: SyncCollectionConfig<T>
) => {
  const firstSync = Deferred.makeUnsafe<undefined>()
  let abortSync: (() => void) | null = null

  const sync: SyncConfig<T, string> = {
    sync: ({ begin, commit, write, collection, markReady }) => {
      let stopped = false
      let catchUp: readonly SyncMessage<T>[] | null = null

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
        const receipt = commit()
        // WARN(contract): `syncLoop` writes the very array `sync` returned right after it, so identity marks a catch-up; persisted writes show up later.
        if (items === catchUp && config.onCaughtUp) {
          catchUp = null
          const { onCaughtUp } = config
          runtime.runFork(
            whenVisible(receipt).pipe(
              Effect.andThen(() =>
                Effect.sync(() => {
                  if (!stopped) {
                    onCaughtUp()
                  }
                })
              )
            )
          )
        }
      }

      markReady()
      const fiber = runtime.runFork(
        syncLoop({
          collection,
          events: config.events,
          firstSync,
          isOnline: () => onlineManager.isOnline(),
          onUnauthorized: config.onUnauthorized,
          report: (failure) => posthog.captureException(failure),
          // WARN(engine): iOS suspends sockets silently, so every return to the foreground restarts the subscription and catches up.
          restartOn: foregrounded,
          sync: (rows) =>
            config.sync(rows).pipe(
              Effect.tap((messages) =>
                Effect.sync(() => {
                  catchUp = messages
                })
              )
            ),
          waitOnline: whenOnline,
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

  return {
    autoIndex: 'eager' as const,
    defaultIndexType: BasicIndex,
    getKey: config.getKey,
    id: config.id,
    sync,
    utils: {
      abortSync: () => abortSync?.(),
      isSynced: () => Deferred.isDoneUnsafe(firstSync),
      whenSynced: () => Effect.runPromise(Deferred.await(firstSync)),
    },
  }
}
