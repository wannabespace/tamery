import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ChatMessagePartRow } from './schemas'

export const ChatMessagePartEvents = Rpc.make('ChatMessagePartEvents', {
  stream: true,
  success: SyncChange(ChatMessagePartRow),
}).middleware(Auth)
