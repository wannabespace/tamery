import { Layer } from 'effect'

import { Connections } from './connections'
import { ConnectionResources } from './resources'
import { SchemaNotes } from './schema-notes'

export { Connections } from './connections'
export { connectionsErrors } from './errors'
export { ConnectionResources } from './resources'
export { SchemaNotes } from './schema-notes'

export const connectionsLayer = SchemaNotes.layer.pipe(
  Layer.provideMerge(Connections.layer),
  Layer.provideMerge(ConnectionResources.layer)
)
