import { makeRpc } from '@tamery/shared/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ChatRow } from './schemas'

export const ChatEvents = makeRpc('ChatEvents', {
  stream: true,
  success: SyncChange(ChatRow),
}).middleware(Auth)
