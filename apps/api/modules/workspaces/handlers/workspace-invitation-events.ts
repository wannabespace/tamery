import { WorkspacesRpcs } from '@tamery/api-contract/workspaces'

import { createEvents } from '~/rpc/sync'

import { invitationEvents } from '../publishers'

export const workspaceInvitationEventsHandler = WorkspacesRpcs.toLayerHandler(
  'WorkspaceInvitationEvents',
  createEvents(invitationEvents)
)
