import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const AbortChatStream = Rpc.make('AbortChatStream', {
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)
