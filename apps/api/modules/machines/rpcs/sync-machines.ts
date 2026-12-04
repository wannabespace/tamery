import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Machine } from './schemas'

export const SyncMachines = Rpc.make('SyncMachines', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Machine)),
}).middleware(Auth)
