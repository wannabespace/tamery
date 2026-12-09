import { Layer } from 'effect'

import { connectionEventsHandler } from './connection-events'
import { connectionResourceEventsHandler } from './connection-resource-events'
import { createConnectionHandler } from './create-connection'
import { createConnectionResourceHandler } from './create-connection-resource'
import { moveConnectionHandler } from './move-connection'
import { removeConnectionHandler } from './remove-connection'
import { removeConnectionResourceHandler } from './remove-connection-resource'
import { resolveConnectionHandler } from './resolve-connection'
import { syncConnectionResourcesHandler } from './sync-connection-resources'
import { syncConnectionsHandler } from './sync-connections'
import { updateConnectionHandler } from './update-connection'

export const connectionsHandlers = Layer.mergeAll(
  connectionEventsHandler,
  connectionResourceEventsHandler,
  createConnectionHandler,
  createConnectionResourceHandler,
  moveConnectionHandler,
  removeConnectionHandler,
  removeConnectionResourceHandler,
  resolveConnectionHandler,
  syncConnectionResourcesHandler,
  syncConnectionsHandler,
  updateConnectionHandler
)
