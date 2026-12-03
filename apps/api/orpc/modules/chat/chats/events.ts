import { events as handler } from '~/modules/chat/routers/chats/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
