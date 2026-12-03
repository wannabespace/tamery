import { sync as handler } from '~/modules/chat/routers/chats/sync'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(handler)
