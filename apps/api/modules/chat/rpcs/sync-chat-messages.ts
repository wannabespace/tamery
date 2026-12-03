import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ChatMessageRow } from './chat-message-events'

export const SyncChatMessages = Rpc.make('SyncChatMessages', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessageRow)),
}).middleware(Auth)
