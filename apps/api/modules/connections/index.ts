import { Layer } from 'effect'

import { Connections } from './connections'
import { ConnectionResources } from './resources'

export { Connections } from './connections'
export { ConnectionResources } from './resources'

export const connectionsLayer = Connections.layer.pipe(
  Layer.provideMerge(ConnectionResources.layer)
)
