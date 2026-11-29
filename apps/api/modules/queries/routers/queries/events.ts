import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

import { output, publisher } from '../../publisher'

export const events = createEventsEndpoint(output, publisher)
