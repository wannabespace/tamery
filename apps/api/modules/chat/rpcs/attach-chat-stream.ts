import { chatEffort } from '@tamery/ai/models/settings'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions, RequiredPermission } from '../../../rpc/middleware'
import { ChatChunk, LocalTools, StartTurnError } from './schemas'

export const AttachChatStream = Rpc.make('AttachChatStream', {
  defect: RpcDefect,
  error: Schema.Union(StartTurnError),
  payload: {
    chatId: Uuid7,
    effort: Schema.optional(chatEffort),
    fast: Schema.optional(Schema.Boolean),
    localTools: LocalTools,
    model: Schema.optional(Schema.String),
    providerId: Schema.optional(Uuid7),
  },
  stream: true,
  success: ChatChunk,
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
