import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api, eventStream } from '~/lib/api'
import { persistence } from '~/lib/database'
import type { BaseTable } from '~/lib/sync'
import { PERSISTED_SCHEMA_VERSION, syncCollectionOptions } from '~/lib/sync'

export interface SchemaNote extends BaseTable {
  column: string | null
  connectionResourceId: string
  note: string
  schema: string | null
  table: string | null
}

export const createSchemaNotesCollection = () =>
  createCollection(
    persistedCollectionOptions({
      ...syncCollectionOptions<SchemaNote>({
        events: eventStream(api.schemaNotes.events()),
        getKey: (item) => item.id,
        id: 'schema-notes',
        mutations: {
          delete: (id) => api.schemaNotes.remove({ id }),
          insert: (value) => api.schemaNotes.create(value),
          update: (id, { note }) => api.schemaNotes.update({ id, note }),
        },
        sync: (rows) => api.schemaNotes.sync(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
