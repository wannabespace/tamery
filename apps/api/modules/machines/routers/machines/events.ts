import { machinesSelectSchema } from '@tamery/db/schema'

import {
  createEvents,
  createSyncOutputSchema,
  createSyncPublisher,
} from '~/rpc/sync'

const output = createSyncOutputSchema(machinesSelectSchema)

export const publisher = createSyncPublisher(output, 'orpc:publisher:machines:')
export const events = createEvents(publisher)
