import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Workspace } from './schemas'

export const WorkspaceEvents = Rpc.make('WorkspaceEvents', {
  stream: true,
  success: SyncChange(Workspace),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
