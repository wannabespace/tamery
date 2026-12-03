import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ConnectionMachine } from './schemas'

export const SyncConnectionMachines = Rpc.make('SyncConnectionMachines', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(ConnectionMachine))),
}).middleware(Auth)
