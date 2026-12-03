import { events as handler } from '~/modules/machines/routers/connection-machines/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
