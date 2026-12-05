import { ConnectionsRpcs } from '@tamery/api-contract/connections'

import { createEvents } from '~/rpc/sync'

import { resourcesPublisher } from '../publishers'

export const connectionResourceEventsHandler = ConnectionsRpcs.toLayerHandler(
  'ConnectionResourceEvents',
  createEvents(resourcesPublisher)
)
