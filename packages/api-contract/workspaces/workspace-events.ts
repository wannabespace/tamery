import { makeRpc } from '@tamery/shared/rpc'

import { Auth, LogPayload } from '../middleware'
import { SyncChange } from '../schemas'
import { Workspace } from './schemas'

export const WorkspaceEvents = makeRpc('WorkspaceEvents', {
  stream: true,
  success: SyncChange(Workspace),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
