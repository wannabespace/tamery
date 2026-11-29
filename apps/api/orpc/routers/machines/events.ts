import { machinesSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'
import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

const output = createSyncOutputSchema(machinesSelectSchema)

export const publisher = createSyncPublisher(output, 'orpc:publisher:machines:')
export const events = createEventsEndpoint(output, publisher)
