import {
  connections,
  connectionsResourcesSelectSchema,
  connectionsSelectSchema,
  schemaNotesSelectSchema,
} from '@tamery/db/schema'
import { omit } from '@tamery/shared/utils'
import { getColumns } from 'drizzle-orm'

import {
  createSyncOutputSchema,
  createSyncPublisher,
} from '~/orpc/lib/sync-publisher'

/** WARN(security): A device persists synced rows as-is, so the string reaches it only through `resolve`. */
export const syncedColumns = omit(getColumns(connections), ['connectionString'])

export const connectionsOutput = createSyncOutputSchema(
  connectionsSelectSchema.omit({ connectionString: true })
)

export const connectionsPublisher = createSyncPublisher(
  connectionsOutput,
  'orpc:publisher:connections:'
)

export const resourcesOutput = createSyncOutputSchema(
  connectionsResourcesSelectSchema
)

export const resourcesPublisher = createSyncPublisher(
  resourcesOutput,
  'orpc:publisher:connections-resources:'
)

export const schemaNotesOutput = createSyncOutputSchema(schemaNotesSelectSchema)

export const schemaNotesPublisher = createSyncPublisher(
  schemaNotesOutput,
  'orpc:publisher:schema-notes:'
)
