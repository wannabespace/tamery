import { events as handler } from '~/modules/connections/routers/connections-resources/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
