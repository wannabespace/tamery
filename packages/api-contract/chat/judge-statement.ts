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
import { ToolCallId, UnpaidError } from './schemas'

export const JudgeStatement = makeRpc('JudgeStatement', {
  error: Schema.Union([ConnectionResourceNotFound, ...UnpaidError]),
  payload: {
    /** WARN(security): Desktop main sends the file change or command it will run, so a verdict holds only for the stored call it matches. */
    change: Schema.optional(
      Schema.Union([
        Schema.Struct({
          newText: Schema.NullOr(Schema.String),
          oldText: Schema.NullOr(Schema.String),
          path: Schema.String,
          toolName: Schema.Literals(['delete_file', 'edit_file']),
        }),
        Schema.Struct({
          command: Schema.String,
          toolName: Schema.Literal('run_command'),
        }),
      ])
    ),
    chatId: Uuid7,
    providerId: Schema.optional(Uuid7),
    toolCallId: ToolCallId,
  },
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
