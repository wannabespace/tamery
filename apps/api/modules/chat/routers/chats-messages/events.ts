import { createEvents } from '~/rpc/sync'

import { chatsMessagesPublisher } from '../../publishers'

export const events = createEvents(chatsMessagesPublisher)
