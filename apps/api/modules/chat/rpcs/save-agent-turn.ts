import { ChatNotFound } from '@tamery/shared/errors/chat'
import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { BadRequest, Conflict, NotFound } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions } from '../../../rpc/middleware'
import { Uuid7 } from './remove-chat'

export const NoChat = [ChatNotFound, ConnectionResourceNotFound]

export const SaveAgentTurn = Rpc.make('SaveAgentTurn', {
  error: Schema.Union([BadRequest, Conflict, NotFound, ...NoChat]),
  payload: {
    chatId: Uuid7,
    connectionResourceId: Uuid7,
    messages: Schema.Array(Schema.Unknown).check(
      Schema.isMinLength(1),
      Schema.isMaxLength(2)
    ),
    providerId: Uuid7,
  },
}).middleware(AiPermissions)
