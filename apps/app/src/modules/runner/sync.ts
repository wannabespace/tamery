import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api, eventStream } from '~/lib/api'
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
        events: eventStream(api.queries.events()),
        getKey: (item) => item.id,
        id: 'queries',
        mutations: {
          delete: (id) => api.queries.remove({ id }),
          insert: (value) => api.queries.create(value),
          update: (id, { name }) => api.queries.update({ id, name }),
        },
        sync: (rows) => api.queries.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
