import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ConnectionMachine } from './schemas'

export const ConnectionMachineEvents = Rpc.make('ConnectionMachineEvents', {
  stream: true,
  success: SyncChange(ConnectionMachine),
}).middleware(Auth)
