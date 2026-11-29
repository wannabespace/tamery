import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

import { resourcesOutput, resourcesPublisher } from '../../publishers'

export const events = createEventsEndpoint(resourcesOutput, resourcesPublisher)
