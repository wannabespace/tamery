import { events as handler } from '~/modules/connections/routers/schema-notes/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
