import { createEventsEndpoint } from '~/orpc/lib/legacy-sync'

import { output, publisher } from '../../publisher'

export const events = createEventsEndpoint(output, publisher)
