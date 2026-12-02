import { createEvents } from '~/rpc/sync'

import { chatsPublisher } from '../../publishers'

export const events = createEvents(chatsPublisher)
