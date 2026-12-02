import {
  chatsMessagesPartsSelectSchema,
  chatsMessagesSelectSchema,
  chatsSelectSchema,
} from '@tamery/db/schema'

import { createSyncOutputSchema, createSyncPublisher } from '~/rpc/sync'

export const chatsOutput = createSyncOutputSchema(chatsSelectSchema)
export const chatsPublisher = createSyncPublisher(
  chatsOutput,
  'publisher:chats:'
)

export const chatsMessagesOutput = createSyncOutputSchema(
  chatsMessagesSelectSchema
)
export const chatsMessagesPublisher = createSyncPublisher(
  chatsMessagesOutput,
  'publisher:chats-messages:'
)

export const chatsMessagesPartsOutput = createSyncOutputSchema(
  chatsMessagesPartsSelectSchema
)
export const chatsMessagesPartsPublisher = createSyncPublisher(
  chatsMessagesPartsOutput,
  'publisher:chats-messages-parts:'
)
