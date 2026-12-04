import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ChatMessageRow } from './schemas'

export const ChatMessageEvents = Rpc.make('ChatMessageEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ChatMessageRow),
}).middleware(Auth)
