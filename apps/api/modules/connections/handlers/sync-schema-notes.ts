import { schemaNotes as schemaNotesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

import { ConnectionsRpcs } from '../rpcs'
import { SchemaNote } from '../rpcs/create-schema-note'

export const syncSchemaNotesHandler = ConnectionsRpcs.toLayerHandler(
  'SyncSchemaNotes',
  createUserScopedSync(schemaNotesTable, SchemaNote)
)
