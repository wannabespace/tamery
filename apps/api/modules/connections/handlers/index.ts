import { Layer } from 'effect'

import { connectionEventsHandler } from './connection-events'
import { connectionResourceEventsHandler } from './connection-resource-events'
import { createConnectionHandler } from './create-connection'
import { createConnectionResourceHandler } from './create-connection-resource'
import { createSchemaNoteHandler } from './create-schema-note'
import { moveConnectionHandler } from './move-connection'
import { removeConnectionHandler } from './remove-connection'
import { removeConnectionResourceHandler } from './remove-connection-resource'
import { removeSchemaNoteHandler } from './remove-schema-note'
import { resolveConnectionHandler } from './resolve-connection'
import { schemaNoteEventsHandler } from './schema-note-events'
import { syncConnectionResourcesHandler } from './sync-connection-resources'
import { syncConnectionsHandler } from './sync-connections'
import { syncSchemaNotesHandler } from './sync-schema-notes'
import { updateConnectionHandler } from './update-connection'
import { updateSchemaNoteHandler } from './update-schema-note'

export const connectionsHandlers = Layer.mergeAll(
  connectionEventsHandler,
  connectionResourceEventsHandler,
  createConnectionHandler,
  createConnectionResourceHandler,
  createSchemaNoteHandler,
  moveConnectionHandler,
  removeConnectionHandler,
  removeConnectionResourceHandler,
  removeSchemaNoteHandler,
  resolveConnectionHandler,
  schemaNoteEventsHandler,
  syncConnectionResourcesHandler,
  syncConnectionsHandler,
  syncSchemaNotesHandler,
  updateConnectionHandler,
  updateSchemaNoteHandler
)
