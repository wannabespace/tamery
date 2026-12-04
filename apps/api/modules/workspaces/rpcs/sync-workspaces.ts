import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Workspace } from './schemas'

export const SyncWorkspaces = Rpc.make('SyncWorkspaces', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Workspace)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
