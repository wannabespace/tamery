import { CHAT_LIMITS } from '@tamery/ai/limits'
import { chatEffort } from '@tamery/ai/models/settings'
import {
  AI_PROVIDER_STATUSES,
  MAX_AI_PROVIDERS,
} from '@tamery/shared/ai/provider'
import { BadRequest, Conflict, NotFound } from '@tamery/shared/errors/http'
import { jsonEncoded, makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import { AiPermissions, PaidAi, RequiredPermission } from '../middleware'
import { ChatChunk, LocalTools, ResumeOf, StartTurnError } from './schemas'

export const FailedAgents = Schema.Array(
  Schema.Struct({
    id: Uuid7,
    status: Schema.Literals(AI_PROVIDER_STATUSES),
  })
).check(Schema.isMaxLength(MAX_AI_PROVIDERS))

export const StreamChat = makeRpc('StreamChat', {
  error: Schema.Union([BadRequest, Conflict, NotFound, ...StartTurnError]),
  payload: {
    chatId: Uuid7,
    connectionResourceId: Uuid7,
    effort: Schema.optional(chatEffort),
    failedProviders: Schema.optional(FailedAgents),
    fast: Schema.optional(Schema.Boolean),
    /** WARN(contract): Only a build that runs commands sends its shell; without it the turn offers no `run_command`. */
    commandShell: Schema.optional(Schema.Literals(['cmd', 'sh'])),
    hasFolder: Schema.optional(Schema.Boolean),
    localTools: LocalTools,
    messages: jsonEncoded(Schema.Array(Schema.ObjectKeyword)),
    model: Schema.optional(Schema.String),
    providerId: Schema.optional(Uuid7),
    resumeOf: ResumeOf,
    subagent: Schema.optional(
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
