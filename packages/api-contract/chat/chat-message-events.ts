import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ChatMessageRow } from './schemas'

export const ChatMessageEvents = makeRpc('ChatMessageEvents', {
  stream: true,
  success: SyncChange(ChatMessageRow),
}).middleware(Auth)
