import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ConnectionResource } from './schemas'

export const SyncConnectionResources = Rpc.make('SyncConnectionResources', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionResource)),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
