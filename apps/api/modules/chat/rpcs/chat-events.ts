import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange } from '../../../rpc/schemas'
import { ChatRow } from './schemas'

export const ChatEvents = Rpc.make('ChatEvents', {
  defect: RpcDefect,
  stream: true,
  success: SyncChange(ChatRow),
}).middleware(Auth)
