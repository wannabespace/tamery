import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { ConnectionMachine } from './schemas'

export const SyncConnectionMachines = Rpc.make('SyncConnectionMachines', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionMachine)),
}).middleware(Auth)
