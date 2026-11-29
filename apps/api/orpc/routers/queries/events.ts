import { queriesSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'
import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

const output = createSyncOutputSchema(queriesSelectSchema)

export const publisher = createSyncPublisher(output, 'orpc:publisher:queries:')
export const events = createEventsEndpoint(output, publisher)
