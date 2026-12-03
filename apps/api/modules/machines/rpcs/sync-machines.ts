import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Machine } from './schemas'

export const SyncMachines = Rpc.make('SyncMachines', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Machine))),
}).middleware(Auth)
