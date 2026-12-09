import type { SavedQuery } from '@tamery/api-contract/queries/schemas'
import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { persistence } from '~/core/storage/database'
import type { SyncedRow } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

export type Query = SyncedRow<typeof SavedQuery>

export const createQueriesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Query>({
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.SavedQueryEvents()))
        ),
        getKey: (item) => item.id,
        id: 'queries',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) => api.RemoveSavedQuery({ id })),
          insert: (value) =>
            Effect.andThen(ApiClient, (api) => api.CreateSavedQuery(value)),
          update: (id, { name }) =>
            Effect.andThen(ApiClient, (api) =>
              api.UpdateSavedQuery({ id, name })
            ),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncSavedQueries(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
