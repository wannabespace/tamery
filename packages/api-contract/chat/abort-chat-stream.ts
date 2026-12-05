import { Uuid7 } from '@tamery/shared/schemas'

import { AiPermissions } from '../middleware'
import { makeRpc } from '../rpc'

export const AbortChatStream = makeRpc('AbortChatStream', {
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)
