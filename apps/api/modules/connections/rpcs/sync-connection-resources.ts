import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ConnectionResource } from './create-connection-resource'

export const SyncConnectionResources = Rpc.make('SyncConnectionResources', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(ConnectionResource))),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
