import { CHAT_LIMITS } from '@tamery/ai/limits'
import { chatEffort } from '@tamery/ai/models/settings'
import {
  AI_PROVIDER_STATUSES,
  MAX_AI_PROVIDERS,
} from '@tamery/shared/ai-provider'
import { BadRequest, Conflict, NotFound } from '@tamery/shared/errors/http'
import { RpcDefect } from '@tamery/shared/rpc'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RequiredPermission,
} from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { ChatChunk, LocalTools, StartTurnError } from './schemas'

export const FailedAgents = Schema.Array(
  Schema.Struct({
    id: Uuid7,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  })
).check(Schema.isMaxLength(MAX_AI_PROVIDERS))

export const StreamChat = Rpc.make('StreamChat', {
  defect: RpcDefect,
  error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
  payload: {
    chatId: Uuid7,
    connectionResourceId: Uuid7,
    effort: Schema.optionalKey(chatEffort),
    failedProviders: Schema.optionalKey(FailedAgents),
    fast: Schema.optionalKey(Schema.Boolean),
    localTools: LocalTools,
    messages: Schema.Array(Schema.ObjectKeyword),
    model: Schema.optionalKey(Schema.String),
    providerId: Schema.optionalKey(Uuid7),
    subagent: Schema.optionalKey(
      Schema.Struct({
        parentChatId: Uuid7,
        title: Schema.String.check(
          Schema.isMaxLength(CHAT_LIMITS.subagentTitle)
        ),
      })
    ),
  },
  stream: true,
  success: ChatChunk,
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
