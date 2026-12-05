import { ConnectionsRpcs } from '@tamery/api-contract/connections'

import { createEvents } from '~/rpc/sync'

import { connectionsPublisher } from '../publishers'

export const connectionEventsHandler = ConnectionsRpcs.toLayerHandler(
  'ConnectionEvents',
  createEvents(connectionsPublisher)
)
