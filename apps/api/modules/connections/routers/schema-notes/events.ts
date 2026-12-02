import { createEvents } from '~/rpc/sync'

import { schemaNotesPublisher } from '../../publishers'

export const events = createEvents(schemaNotesPublisher)
