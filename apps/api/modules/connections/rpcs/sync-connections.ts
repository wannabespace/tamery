import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Connection } from './schemas'

export const SyncConnections = Rpc.make('SyncConnections', {
  payload: SyncPayload,
  success: Schema.mutable(Schema.Array(SyncChange(Connection))),
}).middleware(Auth)
