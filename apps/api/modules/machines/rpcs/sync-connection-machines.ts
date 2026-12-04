import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ConnectionMachine } from './schemas'

export const SyncConnectionMachines = Rpc.make('SyncConnectionMachines', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionMachine)),
}).middleware(Auth)
