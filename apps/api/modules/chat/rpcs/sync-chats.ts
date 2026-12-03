import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ChatRow } from './chat-events'

export const SyncChats = Rpc.make('SyncChats', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatRow)),
}).middleware(Auth)
