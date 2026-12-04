import { createEvents } from '~/rpc/sync'

import { invitationEvents } from '../publishers'
import { WorkspacesRpcs } from '../rpcs'

export const workspaceInvitationEventsHandler = WorkspacesRpcs.toLayerHandler(
  'WorkspaceInvitationEvents',
  createEvents(invitationEvents)
)
