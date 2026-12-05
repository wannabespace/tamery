import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { makeRpc } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'

import {
  AiPermissions,
  PaidAi,
  RateLimit,
  RequiredPermission,
  UserRateLimit,
} from '../middleware'
import { ToolCallId } from './schemas'

export const JudgeStatement = makeRpc('JudgeStatement', {
  error: ConnectionResourceNotFound,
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
  .middleware(UserRateLimit)
  .middleware(AiPermissions)
  .annotate(RequiredPermission, 'ai.chat.use')
  .annotate(RateLimit, {
    key: 'ai-judge-statement',
    limit: 120,
    window: '1 hour',
  })
