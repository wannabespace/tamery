import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { Machine } from './schemas'

export const MachineEvents = Rpc.make('MachineEvents', {
  stream: true,
  success: Schema.Union([SyncChange(Machine), KeepAlive]),
}).middleware(Auth)
