import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Machine } from './schemas'

export const MachineEvents = Rpc.make('MachineEvents', {
  stream: true,
  success: SyncChange(Machine),
}).middleware(Auth)
