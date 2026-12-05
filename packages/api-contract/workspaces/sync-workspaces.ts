import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { Workspace } from './schemas'

export const SyncWorkspaces = makeRpc('SyncWorkspaces', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Workspace)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
