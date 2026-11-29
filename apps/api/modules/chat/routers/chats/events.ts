import { createEventsEndpoint } from '~/orpc/lib/sync'

import { chatsOutput, chatsPublisher } from '../../publishers'

export const events = createEventsEndpoint(chatsOutput, chatsPublisher)
