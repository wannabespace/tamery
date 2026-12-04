import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { Connection } from './schemas'

export const SyncConnections = Rpc.make('SyncConnections', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(Connection)),
}).middleware(Auth)
