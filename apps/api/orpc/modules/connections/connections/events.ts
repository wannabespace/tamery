import { events as handler } from '~/modules/connections/routers/connections/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
