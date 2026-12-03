import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RateLimit,
  RequiredPermission,
} from '../../../rpc/middleware'
import { Uuid7 } from '../../../rpc/schemas'
import { ToolCallId } from './schemas'

export const JudgeStatement = Rpc.make('JudgeStatement', {
  error: Schema.Union([ConnectionResourceNotFound, TooManyRequests]),
  payload: { chatId: Uuid7, toolCallId: ToolCallId },
  success: Schema.NullOr(
    Schema.Union([
      Schema.Struct({
        autoRun: Schema.Boolean,
        judge: Schema.Literal('jev'),
        probability: Schema.Number,
      }),
      Schema.Struct({
        autoRun: Schema.Boolean,
        judge: Schema.Literal('fallback'),
      }),
    ])
  ),
})
  .middleware(PaidAi)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
  .annotate(RateLimit, {
    by: 'user',
    key: 'ai-judge-statement',
    limit: 120,
    window: '1 hour',
  })
