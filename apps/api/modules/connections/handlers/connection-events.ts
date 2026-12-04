import { createEvents } from '~/rpc/sync'

import { connectionsPublisher } from '../publishers'
import { ConnectionsRpcs } from '../rpcs'

export const connectionEventsHandler = ConnectionsRpcs.toLayerHandler(
  'ConnectionEvents',
  createEvents(connectionsPublisher)
)
