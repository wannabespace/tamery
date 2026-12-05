import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ConnectionMachine } from './schemas'

export const ConnectionMachineEvents = makeRpc('ConnectionMachineEvents', {
  stream: true,
  success: SyncChange(ConnectionMachine),
}).middleware(Auth)
