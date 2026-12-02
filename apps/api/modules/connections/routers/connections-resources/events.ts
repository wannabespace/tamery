import { createEvents } from '~/rpc/sync'

import { resourcesPublisher } from '../../publishers'

export const events = createEvents(resourcesPublisher)
