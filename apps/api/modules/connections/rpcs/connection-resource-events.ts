import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth, LogPayload } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ConnectionResource } from './schemas'

export const ConnectionResourceEvents = Rpc.make('ConnectionResourceEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ConnectionResource),
})
  .middleware(Auth)
  .annotate(LogPayload, true)
