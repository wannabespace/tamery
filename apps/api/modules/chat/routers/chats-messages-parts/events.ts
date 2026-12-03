import { createEventsEndpoint } from '~/orpc/lib/legacy-sync'

import {
  chatsMessagesPartsOutput,
  chatsMessagesPartsPublisher,
} from '../../publishers'

export const events = createEventsEndpoint(
  chatsMessagesPartsOutput,
  chatsMessagesPartsPublisher
)
