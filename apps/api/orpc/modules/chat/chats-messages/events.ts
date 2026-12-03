import { events as handler } from '~/modules/chat/routers/chats-messages/events'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(handler)
