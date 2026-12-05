import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { ConnectionMachine } from './schemas'

export const ConnectionMachineEvents = makeRpc('ConnectionMachineEvents', {
  stream: true,
  success: SyncChange(ConnectionMachine),
}).middleware(Auth)
