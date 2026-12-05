import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'
import { makeRpc } from '../rpc'

export const GetChatCost = makeRpc('GetChatCost', {
  payload: { chatId: Uuid7 },
  success: Schema.Number,
}).middleware(AiPermissions)
