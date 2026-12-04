import { RpcDefect } from '@tamery/shared/rpc'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const AbortChatStream = Rpc.make('AbortChatStream', {
  defect: RpcDefect,
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)
