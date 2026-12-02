import { connectionMachinesSelectSchema } from '@tamery/db/schema'

import {
  createEvents,
  createSyncOutputSchema,
  createSyncPublisher,
} from '~/rpc/sync'

const output = createSyncOutputSchema(connectionMachinesSelectSchema)

export const publisher = createSyncPublisher(
  output,
  'publisher:connection-machines:'
)
export const events = createEvents(publisher)
