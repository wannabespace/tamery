import { ConnectionsRpcs } from '@tamery/api-contract/connections'

import { createEvents } from '~/rpc/sync'

import { schemaNotesPublisher } from '../publishers'

export const schemaNoteEventsHandler = ConnectionsRpcs.toLayerHandler(
  'SchemaNoteEvents',
  createEvents(schemaNotesPublisher)
)
