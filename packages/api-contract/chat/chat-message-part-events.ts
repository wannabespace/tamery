import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ChatMessagePartRow } from './schemas'

export const ChatMessagePartEvents = Rpc.make('ChatMessagePartEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ChatMessagePartRow),
}).middleware(Auth)
