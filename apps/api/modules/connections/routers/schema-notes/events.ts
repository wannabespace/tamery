import { createEventsEndpoint } from '~/orpc/lib/sync'

import { schemaNotesOutput, schemaNotesPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  schemaNotesOutput,
  schemaNotesPublisher
)
