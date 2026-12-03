import { createEvents } from '~/rpc/sync'

import { resourcesPublisher } from '../publishers'
import { ConnectionsRpcs } from '../rpcs'

export const connectionResourceEventsHandler = ConnectionsRpcs.toLayerHandler(
  'ConnectionResourceEvents',
  createEvents(resourcesPublisher)
)
