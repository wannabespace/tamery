import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ChatMessagePartRow } from './schemas'

export const SyncChatMessageParts = Rpc.make('SyncChatMessageParts', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessagePartRow)),
}).middleware(Auth)
