import { WebSearchNotSupported } from '@tamery/shared/errors/chat'
import { InternalError, NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RequiredPermission,
} from '../../../rpc/middleware'

export const SearchWeb = Rpc.make('SearchWeb', {
  defect: RpcDefect,
  error: Schema.Union([InternalError, NotFound, WebSearchNotSupported]),
  payload: {
    chatId: Uuid7,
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
