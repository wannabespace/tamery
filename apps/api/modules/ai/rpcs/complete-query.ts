import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { RpcDefect } from '@tamery/shared/rpc'
import { limited } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions, RateLimit, UserRateLimit } from '../../../rpc/middleware'
import { PaidAiErrors } from './schemas'

export const CompleteQuery = Rpc.make('CompleteQuery', {
  defect: RpcDefect,
  error: PaidAiErrors,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    prefix: limited(AI_QUERY_LIMITS.query),
    suffix: limited(AI_QUERY_LIMITS.query),
    type: Schema.Enum(ConnectionType),
  },
  success: Schema.String,
})
  .middleware(UserRateLimit)
  .middleware(Permissions)
  .annotate(RateLimit, {
    key: 'ai-complete-query',
    limit: 1200,
    window: '1 hour',
  })
