import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Machine } from './schemas'

export const MachineEvents = Rpc.make('MachineEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(Machine),
}).middleware(Auth)
