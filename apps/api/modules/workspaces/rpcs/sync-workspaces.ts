import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Workspace } from './create-workspace'

export const SyncWorkspaces = Rpc.make('SyncWorkspaces', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Workspace))),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
