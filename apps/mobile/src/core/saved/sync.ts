import type { SavedQuery as SavedQueryRow } from '@tamery/api-contract/queries/schemas'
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

export type SavedQuery = SyncedRow<typeof SavedQueryRow>

export const createSavedQueriesCollection = (onUnauthorized: () => void) =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<SavedQuery>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.SavedQueryEvents()))
        ),
        getKey: (item) => item.id,
        id: 'queries',
        onUnauthorized,
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncSavedQueries(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
