import { createEventsEndpoint } from '~/orpc/lib/legacy-sync'

import { chatsOutput, chatsPublisher } from '../../publishers'

export const events = createEventsEndpoint(chatsOutput, chatsPublisher)
