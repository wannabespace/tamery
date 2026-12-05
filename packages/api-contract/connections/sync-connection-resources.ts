import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { ConnectionResource } from './schemas'

export const SyncConnectionResources = makeRpc('SyncConnectionResources', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionResource)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
