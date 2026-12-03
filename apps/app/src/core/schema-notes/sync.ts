import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'

import { api } from '~/lib/api'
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
        events: api.SchemaNoteEvents(),
        getKey: (item) => item.id,
        id: 'schema-notes',
        mutations: {
          delete: (id) => api.RemoveSchemaNote({ id }),
          insert: (value) => api.CreateSchemaNote(value),
          update: (id, { note }) => api.UpdateSchemaNote({ id, note }),
        },
        sync: (rows) => api.SyncSchemaNotes(rows),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
