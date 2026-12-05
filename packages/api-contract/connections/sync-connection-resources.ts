import { Schema } from 'effect'

import { Auth, LogPayload } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { ConnectionResource } from './schemas'

export const SyncConnectionResources = makeRpc('SyncConnectionResources', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionResource)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
