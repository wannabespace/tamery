import { KeepAlive } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ConnectionMachine } from './create-connection-machine'

export const ConnectionMachineEvents = Rpc.make('ConnectionMachineEvents', {
  stream: true,
  success: Schema.Union([SyncChange(ConnectionMachine), KeepAlive]),
}).middleware(Auth)
