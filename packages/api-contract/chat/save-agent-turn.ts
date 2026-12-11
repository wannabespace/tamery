import { BadRequest, Conflict, NotFound } from '@tamery/shared/errors/http'
import { jsonEncoded, makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions } from '../middleware'
import { NoChat, ResumeOf } from './schemas'

export const SaveAgentTurn = makeRpc('SaveAgentTurn', {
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
    resumeOf: ResumeOf,
  },
}).middleware(AiPermissions)
