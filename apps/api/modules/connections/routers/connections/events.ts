import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

import { connectionsOutput, connectionsPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  connectionsOutput,
  connectionsPublisher
)
