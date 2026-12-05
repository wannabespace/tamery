import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange } from '../schemas'
import { Machine } from './schemas'

export const MachineEvents = makeRpc('MachineEvents', {
  stream: true,
  success: SyncChange(Machine),
}).middleware(Auth)
