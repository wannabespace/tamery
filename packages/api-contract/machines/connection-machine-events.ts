import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ConnectionMachine } from './schemas'

export const ConnectionMachineEvents = Rpc.make('ConnectionMachineEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ConnectionMachine),
}).middleware(Auth)
