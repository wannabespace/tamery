import { createEventsEndpoint } from '~/orpc/lib/sync'

import { connectionsOutput, connectionsPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  connectionsOutput,
  connectionsPublisher
)
