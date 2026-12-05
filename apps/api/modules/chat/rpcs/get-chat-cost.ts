import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'

export const GetChatCost = Rpc.make('GetChatCost', {
  defect: RpcDefect,
  payload: { chatId: Uuid7 },
  success: Schema.Number,
}).middleware(AiPermissions)
