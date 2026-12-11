import { WebSearchNotSupported } from '@tamery/shared/errors/chat'
import { InternalError, NotFound } from '@tamery/shared/errors/http'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions, PaidAi, RequiredPermission } from '../middleware'
import { UnpaidError } from './schemas'

export const SearchWeb = makeRpc('SearchWeb', {
  error: Schema.Union([
    InternalError,
    NotFound,
    WebSearchNotSupported,
    ...UnpaidError,
  ]),
  payload: {
    chatId: Uuid7,
    providerId: Schema.optional(Uuid7),
    query: Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(500)),
  },
  success: Schema.Struct({
    answer: Schema.String,
    sources: Schema.Array(
      Schema.Struct({ title: Schema.String, url: Schema.String })
    ),
  }),
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
