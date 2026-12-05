import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { FILTER_OPERATORS } from '@tamery/shared/filters'
import { RpcDefect } from '@tamery/shared/rpc'
import { limited } from '@tamery/shared/schemas'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions, RateLimit, UserRateLimit } from '../../../rpc/middleware'
import { PaidAiErrors } from './schemas'

export const GenerateFilters = Rpc.make('GenerateFilters', {
  defect: RpcDefect,
  error: PaidAiErrors,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    prompt: limited(AI_QUERY_LIMITS.prompt),
  },
  success: Schema.Struct({
    filters: Schema.Array(
      Schema.Struct({
        column: Schema.String,
        operator: Schema.Literals(FILTER_OPERATORS),
        values: Schema.Array(Schema.String),
      })
    ),
    ignored: Schema.Array(Schema.String),
    orderBy: Schema.Record(Schema.String, Schema.Literals(['ASC', 'DESC'])),
  }),
})
  .middleware(UserRateLimit)
  .middleware(Permissions)
  .annotate(RateLimit, {
    key: 'ai-filters',
    limit: 100,
    window: '1 hour',
  })
