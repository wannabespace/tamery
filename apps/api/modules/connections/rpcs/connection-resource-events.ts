import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ConnectionResource } from './create-connection-resource'

export const ConnectionResourceEvents = Rpc.make('ConnectionResourceEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ConnectionResource), KeepAlive]),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
