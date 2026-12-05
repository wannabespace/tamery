import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { Machine } from './schemas'

export const SyncMachines = makeRpc('SyncMachines', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Machine)),
}).middleware(Auth)
