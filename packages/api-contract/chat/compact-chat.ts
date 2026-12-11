import { InternalError } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions, PaidAi, RequiredPermission } from '../middleware'
import { UnpaidError } from './schemas'

export const CompactChat = makeRpc('CompactChat', {
  error: Schema.Union([InternalError, ...UnpaidError]),
  payload: { chatId: Uuid7, providerId: Schema.optional(Uuid7) },
  success: Schema.Boolean,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
