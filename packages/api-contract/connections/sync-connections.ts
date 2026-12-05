import { makeRpc } from '@tamery/shared/rpc'
import { Schema } from 'effect'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { Connection } from './schemas'

export const SyncConnections = makeRpc('SyncConnections', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Connection)),
}).middleware(Auth)
