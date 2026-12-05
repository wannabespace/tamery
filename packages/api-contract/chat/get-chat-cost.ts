import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'

export const GetChatCost = makeRpc('GetChatCost', {
  payload: { chatId: Uuid7 },
  success: Schema.Number,
}).middleware(AiPermissions)
