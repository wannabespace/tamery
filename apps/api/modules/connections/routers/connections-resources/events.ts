import { createEventsEndpoint } from '~/orpc/lib/sync'

import { resourcesOutput, resourcesPublisher } from '../../publishers'

export const events = createEventsEndpoint(resourcesOutput, resourcesPublisher)
