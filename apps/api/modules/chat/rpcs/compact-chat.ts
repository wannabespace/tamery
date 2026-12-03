import { InternalError } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RequiredPermission,
} from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'

export const CompactChat = Rpc.make('CompactChat', {
  error: InternalError,
  payload: { chatId: Uuid7 },
  success: Schema.Boolean,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
