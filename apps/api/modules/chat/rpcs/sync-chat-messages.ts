import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Auth } from '../../../rpc/middleware'
import { SyncChange, SyncPayload } from '../../../rpc/schemas'
import { ChatMessageRow } from './schemas'

export const SyncChatMessages = Rpc.make('SyncChatMessages', {
  defect: RpcDefect,
  payload: SyncPayload,
  success: Schema.Array(SyncChange(ChatMessageRow)),
}).middleware(Auth)
