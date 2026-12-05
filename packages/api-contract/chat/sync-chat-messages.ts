import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { ChatMessageRow } from './schemas'

export const SyncChatMessages = makeRpc('SyncChatMessages', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessageRow)),
}).middleware(Auth)
