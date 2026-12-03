import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ChatMessageRow } from './schemas'

export const ChatMessageEvents = Rpc.make('ChatMessageEvents', {
  stream: true,
  success: SyncChange(ChatMessageRow),
}).middleware(Auth)
