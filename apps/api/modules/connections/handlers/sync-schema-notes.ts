import { ConnectionsRpcs } from '@tamery/api-contract/connections'
import { SchemaNote } from '@tamery/api-contract/connections/schemas'
import { schemaNotes as schemaNotesTable } from '@tamery/db/schema'

import { createUserScopedSync } from '~/rpc/sync'

export const syncSchemaNotesHandler = ConnectionsRpcs.toLayerHandler(
  'SyncSchemaNotes',
  createUserScopedSync(schemaNotesTable, SchemaNote)
)
