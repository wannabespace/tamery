import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Connection } from './schemas'

export const ConnectionEvents = Rpc.make('ConnectionEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(Connection),
}).middleware(Auth)
