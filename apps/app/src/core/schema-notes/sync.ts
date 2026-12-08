import { persistedCollectionOptions } from '@tanstack/browser-db-sqlite-persistence'
import { createCollection } from '@tanstack/react-db'
import { Effect, Stream } from 'effect'

import { ApiClient } from '~/core/api/api'
import { persistence } from '~/core/storage/database'
import type { BaseTable } from '~/core/storage/sync'
import {
  PERSISTED_SCHEMA_VERSION,
  syncCollectionOptions,
} from '~/core/storage/sync'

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
        events: Stream.unwrap(
          ApiClient.pipe(Effect.map((api) => api.SchemaNoteEvents()))
        ),
        getKey: (item) => item.id,
        id: 'schema-notes',
        mutations: {
          delete: (id) =>
            Effect.andThen(ApiClient, (api) => api.RemoveSchemaNote({ id })),
          insert: (value) =>
            Effect.andThen(ApiClient, (api) => api.CreateSchemaNote(value)),
          update: (id, { note }) =>
            Effect.andThen(ApiClient, (api) =>
              api.UpdateSchemaNote({ id, note })
            ),
        },
        sync: (rows) =>
          Effect.andThen(ApiClient, (api) => api.SyncSchemaNotes(rows)),
      }),
      persistence,
      schemaVersion: PERSISTED_SCHEMA_VERSION,
    })
  )
