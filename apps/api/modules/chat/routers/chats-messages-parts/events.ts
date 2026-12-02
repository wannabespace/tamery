import { createEvents } from '~/rpc/sync'

import { chatsMessagesPartsPublisher } from '../../publishers'

export const events = createEvents(chatsMessagesPartsPublisher)
