import { chatsSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'
import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

const output = createSyncOutputSchema(chatsSelectSchema)

export const publisher = createSyncPublisher(output, 'orpc:publisher:chats:')
export const events = createEventsEndpoint(output, publisher)
