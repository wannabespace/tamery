import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const GetChatCost = Rpc.make('GetChatCost', {
  defect: RpcDefect,
  payload: { chatId: Uuid7 },
  success: Schema.Number,
}).middleware(AiPermissions)
