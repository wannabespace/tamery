import { WorkspacesRpcs } from '~/modules/workspaces/rpcs'
import { createSync } from '~/orpc/lib/sync'

export const sync = createSync(WorkspacesRpcs.accessHandler('SyncWorkspaces'))
