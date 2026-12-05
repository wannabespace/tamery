import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { Workspace } from './schemas'

export const SyncWorkspaces = makeRpc('SyncWorkspaces', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Workspace)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
