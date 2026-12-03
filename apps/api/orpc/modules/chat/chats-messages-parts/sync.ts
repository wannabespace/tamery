import { sync as handler } from '~/modules/chat/routers/chats-messages-parts/sync'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(handler)
