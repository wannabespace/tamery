import { createEventsEndpoint } from '~/orpc/lib/legacy-sync'

import { chatsMessagesOutput, chatsMessagesPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  chatsMessagesOutput,
  chatsMessagesPublisher
)
