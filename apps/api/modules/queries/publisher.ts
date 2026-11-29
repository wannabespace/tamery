import { queriesSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'

export const output = createSyncOutputSchema(queriesSelectSchema)

export const publisher = createSyncPublisher(output, 'orpc:publisher:queries:')
