import { createEventsEndpoint } from '~/orpc/lib/sync-procedures'

import { schemaNotesOutput, schemaNotesPublisher } from '../../publishers'

export const events = createEventsEndpoint(
  schemaNotesOutput,
  schemaNotesPublisher
)
