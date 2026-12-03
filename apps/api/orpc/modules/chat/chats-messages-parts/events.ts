import { events as handler } from '~/modules/chat/routers/chats-messages-parts/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
