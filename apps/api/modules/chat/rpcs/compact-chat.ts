import { InternalError } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RequiredPermission,
} from '../../../rpc/middleware'

export const CompactChat = Rpc.make('CompactChat', {
  defect: RpcDefect,
  error: InternalError,
  payload: { chatId: Uuid7 },
  success: Schema.Boolean,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
