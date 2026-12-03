import { events as handler } from '~/modules/queries/routers/queries/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
