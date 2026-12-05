import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { ConnectionMachine } from './schemas'

export const SyncConnectionMachines = makeRpc('SyncConnectionMachines', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ConnectionMachine)),
}).middleware(Auth)
