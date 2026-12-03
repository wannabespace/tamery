import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import {
  AiBudgetSpent,
  PaidCallsBusy,
  WeeklyLimitReached,
} from '@tamery/shared/errors/billing'
import { TooManyRequests } from '@tamery/shared/errors/http'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions, RateLimit } from '../../../rpc/middleware'

export const limited = (max: number) =>
  Schema.String.check(Schema.isMaxLength(max))

export const PaidAiErrors = Schema.Union([
  AiBudgetSpent,
  AiRequestFailed,
  PaidCallsBusy,
  TooManyRequests,
  WeeklyLimitReached,
])

export const CompleteQuery = Rpc.make('CompleteQuery', {
  error: PaidAiErrors,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    prefix: limited(AI_QUERY_LIMITS.query),
    suffix: limited(AI_QUERY_LIMITS.query),
    type: Schema.Enum(ConnectionType),
  },
  success: Schema.String,
})
  .middleware(Permissions)
  .annotate(RateLimit, {
    by: 'user',
    key: 'ai-complete-query',
    limit: 1200,
    window: '1 hour',
  })
