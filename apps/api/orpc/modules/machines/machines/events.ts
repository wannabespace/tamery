import { events as handler } from '~/modules/machines/routers/machines/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
