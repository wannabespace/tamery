import { BadRequest, Conflict, NotFound } from '@tamery/shared/errors/http'
import { jsonEncoded, RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { NoChat } from './schemas'

export const SaveAgentTurn = Rpc.make('SaveAgentTurn', {
  defect: RpcDefect,
  error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
  payload: {
    aiTitle: Schema.optional(Schema.Boolean),
    chatId: Uuid7,
    connectionResourceId: Uuid7,
    messages: jsonEncoded(
      Schema.Array(Schema.Unknown).check(
        Schema.isMinLength(1),
        Schema.isMaxLength(2)
      )
    ),
    providerId: Uuid7,
  },
}).middleware(AiPermissions)
