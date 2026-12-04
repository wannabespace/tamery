import { WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { createEventsEndpoint } from '~/orpc/lib/sync'

export const events = createEventsEndpoint(
  WorkspacesRpcs.accessHandler('WorkspaceEvents')
)
