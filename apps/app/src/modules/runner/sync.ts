import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api } from '~/lib/api'
import { persistence } from '~/lib/database'
import type { BaseTable } from '~/lib/sync'
import { PERSISTED_SCHEMA_VERSION, syncCollectionOptions } from '~/lib/sync'

export interface Query extends BaseTable {
  connectionResourceId: string
  name: string
  query: string
}

export const createQueriesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<Query>({
        events: api.SavedQueryEvents(),
        getKey: (item) => item.id,
        id: 'queries',
        mutations: {
          delete: (id) => api.RemoveSavedQuery({ id }),
          insert: (value) => api.CreateSavedQuery(value),
          update: (id, { name }) => api.UpdateSavedQuery({ id, name }),
        },
        sync: (rows) => api.SyncSavedQueries(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
