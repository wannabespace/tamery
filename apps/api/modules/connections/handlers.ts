import * as connections from './routers/connections'
import * as connectionsResources from './routers/connections-resources'
import * as schemaNotes from './routers/schema-notes'
import { ConnectionsRpcs } from './rpcs'

export const connectionsHandlers = ConnectionsRpcs.toLayer({
  'connections.create': connections.create,
  'connections.events': connections.events,
  'connections.move': connections.move,
  'connections.remove': connections.remove,
  'connections.resolve': connections.resolve,
  'connections.sync': connections.sync,
  'connections.update': connections.update,
  'connectionsResources.create': connectionsResources.create,
  'connectionsResources.events': connectionsResources.events,
  'connectionsResources.remove': connectionsResources.remove,
  'connectionsResources.sync': connectionsResources.sync,
  'schemaNotes.create': schemaNotes.create,
  'schemaNotes.events': schemaNotes.events,
  'schemaNotes.remove': schemaNotes.remove,
  'schemaNotes.sync': schemaNotes.sync,
  'schemaNotes.update': schemaNotes.update,
})
