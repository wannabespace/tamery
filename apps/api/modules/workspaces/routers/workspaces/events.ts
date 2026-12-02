import { workspacesSelectSchema } from '@tamery/db/schema'
import { workspaceRole } from '@tamery/shared/workspace'

import {
  createEvents,
  createSyncOutputSchema,
  createSyncPublisher,
} from '~/rpc/sync'

export const output = createSyncOutputSchema(
  workspacesSelectSchema.extend({ role: workspaceRole })
)

export const publisher = createSyncPublisher(
  output,
  'publisher:workspaces:'
)
export const events = createEvents(publisher)
