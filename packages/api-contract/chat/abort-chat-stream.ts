import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'

import { AiPermissions } from '../middleware'

export const AbortChatStream = makeRpc('AbortChatStream', {
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)
