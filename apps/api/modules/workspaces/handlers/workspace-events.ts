import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'

import { createEvents } from '~/rpc/sync'

import { workspaceEvents } from '../publishers'

export const workspaceEventsHandler = WorkspacesRpcs.toLayerHandler(
  'WorkspaceEvents',
  createEvents(workspaceEvents)
)
