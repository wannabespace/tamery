import { createEvents } from '~/rpc/sync'

import { schemaNotesPublisher } from '../publishers'
import { ConnectionsRpcs } from '../rpcs'

export const schemaNoteEventsHandler = ConnectionsRpcs.toLayerHandler(
  'SchemaNoteEvents',
  createEvents(schemaNotesPublisher)
)
