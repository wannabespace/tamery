import { createEventsEndpoint } from '~/orpc/lib/sync'

import { output, publisher } from '../../publisher'

export const events = createEventsEndpoint(output, publisher)
