import { createEvents } from '~/rpc/sync'

import { connectionsPublisher } from '../../publishers'

export const events = createEvents(connectionsPublisher)
