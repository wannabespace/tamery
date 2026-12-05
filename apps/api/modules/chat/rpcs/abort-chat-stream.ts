import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'

export const AbortChatStream = Rpc.make('AbortChatStream', {
  defect: RpcDefect,
  payload: { chatId: Uuid7 },
}).middleware(AiPermissions)
