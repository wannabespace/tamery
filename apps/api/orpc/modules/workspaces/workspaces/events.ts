import { events as handler } from '~/modules/workspaces/routers/workspaces/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
