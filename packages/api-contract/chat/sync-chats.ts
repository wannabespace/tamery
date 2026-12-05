import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange, SyncPayload } from '../schemas'
import { ChatRow } from './schemas'

export const SyncChats = Rpc.make('SyncChats', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatRow)),
}).middleware(Auth)
