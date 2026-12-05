import { ConnectionResourceNotFound } from '@tamery/shared/errors/connections'
import { RpcDefect } from '@tamery/shared/rpc'
import { Uuid7 } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import {
  AiPermissions,
  PaidAi,
  RateLimit,
  RequiredPermission,
  UserRateLimit,
} from '../../../rpc/middleware'
import { ToolCallId } from './schemas'

export const JudgeStatement = Rpc.make('JudgeStatement', {
  defect: RpcDefect,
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
