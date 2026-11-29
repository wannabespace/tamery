import { createEventsEndpoint } from '~/orpc/lib/sync'

import {
  chatsMessagesPartsOutput,
  chatsMessagesPartsPublisher,
} from '../../publishers'

export const events = createEventsEndpoint(
  chatsMessagesPartsOutput,
  chatsMessagesPartsPublisher
)
