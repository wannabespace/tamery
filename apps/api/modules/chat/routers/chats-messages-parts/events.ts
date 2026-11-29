import { chatsMessagesPartsSelectSchema } from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/orpc/lib/sync'
import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

const output = createSyncOutputSchema(chatsMessagesPartsSelectSchema)

export const publisher = createSyncPublisher(
  output,
  'orpc:publisher:chats-messages-parts:'
)
export const events = createEventsEndpoint(output, publisher)
