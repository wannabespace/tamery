import { chatEffort } from '@tamery/ai/models/settings'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { AiPermissions, RequiredPermission } from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { ChatChunk, LocalTools, StartTurnError } from './schemas'

export const AttachChatStream = Rpc.make('AttachChatStream', {
  defect: RpcDefect,
  error: Schema.Union(StartTurnError),
  payload: {
    chatId: Uuid7,
    effort: Schema.optionalKey(chatEffort),
    fast: Schema.optionalKey(Schema.Boolean),
    localTools: LocalTools,
    model: Schema.optionalKey(Schema.String),
    providerId: Schema.optionalKey(Uuid7),
  },
  stream: true,
  success: ChatChunk,
})
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
