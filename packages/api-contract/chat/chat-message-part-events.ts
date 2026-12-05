import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ChatMessagePartRow } from './schemas'

export const ChatMessagePartEvents = makeRpc('ChatMessagePartEvents', {
  stream: true,
  success: SyncChange(ChatMessagePartRow),
}).middleware(Auth)
