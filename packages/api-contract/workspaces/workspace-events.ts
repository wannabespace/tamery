import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../middleware'
import { SyncChange } from '../schemas'
import { Workspace } from './schemas'

export const WorkspaceEvents = Rpc.make('WorkspaceEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(Workspace),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
