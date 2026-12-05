import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { Machine } from './schemas'

export const SyncMachines = makeRpc('SyncMachines', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Machine)),
}).middleware(Auth)
