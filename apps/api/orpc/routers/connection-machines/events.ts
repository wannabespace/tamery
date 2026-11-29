import { connectionMachinesSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'
import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

const output = createSyncOutputSchema(connectionMachinesSelectSchema)

export const publisher = createSyncPublisher(
  output,
  'orpc:publisher:connection-machines:'
)
export const events = createEventsEndpoint(output, publisher)
