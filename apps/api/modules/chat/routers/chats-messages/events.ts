import { createEventsEndpoint } from '~/orpc/lib/sync'

import { chatsMessagesOutput, chatsMessagesPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  chatsMessagesOutput,
  chatsMessagesPublisher
)
