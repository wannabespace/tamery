import { Schema } from 'effect'

import { Auth } from '../middleware'
import { makeRpc } from '../rpc'
import { SyncChange, SyncPayload } from '../schemas'
import { ChatMessagePartRow } from './schemas'

export const SyncChatMessageParts = makeRpc('SyncChatMessageParts', {
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessagePartRow)),
}).middleware(Auth)
