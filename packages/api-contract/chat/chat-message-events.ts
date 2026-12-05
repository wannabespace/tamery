import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../middleware'
import { SyncChange } from '../schemas'
import { ChatMessageRow } from './schemas'

export const ChatMessageEvents = Rpc.make('ChatMessageEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ChatMessageRow),
}).middleware(Auth)
