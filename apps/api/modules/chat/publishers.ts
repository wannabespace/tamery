import {
  chatsMessagesPartsSelectSchema,
  chatsMessagesSelectSchema,
  chatsSelectSchema,
} from '@tamery/db/schema'

import {
  createSyncOutputSchema,
  createSyncPublisher,
} from '~/orpc/lib/sync-publisher'

export const chatsOutput = createSyncOutputSchema(chatsSelectSchema)
export const chatsPublisher = createSyncPublisher(
  chatsOutput,
  'orpc:publisher:chats:'
)

export const chatsMessagesOutput = createSyncOutputSchema(
  chatsMessagesSelectSchema
)
export const chatsMessagesPublisher = createSyncPublisher(
  chatsMessagesOutput,
  'orpc:publisher:chats-messages:'
)

export const chatsMessagesPartsOutput = createSyncOutputSchema(
  chatsMessagesPartsSelectSchema
)
export const chatsMessagesPartsPublisher = createSyncPublisher(
  chatsMessagesPartsOutput,
  'orpc:publisher:chats-messages-parts:'
)
