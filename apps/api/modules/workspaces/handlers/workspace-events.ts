import { createEvents } from '~/rpc/sync'

import { workspaceEvents } from '../publishers'
import { WorkspacesRpcs } from '../rpcs'

export const workspaceEventsHandler = WorkspacesRpcs.toLayerHandler(
  'WorkspaceEvents',
  createEvents(workspaceEvents)
)
