import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { FILTER_OPERATORS } from '@tamery/shared/filters'
import { Schema } from 'effect'
import { Rpc } from 'effect/rpc'

import { Permissions, RateLimit } from '../../../rpc/middleware'
import { limited } from '../../../rpc/schemas'
import { PaidAiErrors } from './schemas'

export const GenerateFilters = Rpc.make('GenerateFilters', {
  error: PaidAiErrors,
  payload: {
    context: limited(AI_QUERY_LIMITS.context),
    prompt: limited(AI_QUERY_LIMITS.prompt),
  },
  success: Schema.Struct({
    filters: Schema.mutable(
      Schema.Array(
        Schema.Struct({
          column: Schema.String,
          operator: Schema.Literals(FILTER_OPERATORS),
          values: Schema.mutable(Schema.Array(Schema.String)),
        })
      )
    ),
    ignored: Schema.mutable(Schema.Array(Schema.String)),
    orderBy: Schema.Record(Schema.String, Schema.Literals(['ASC', 'DESC'])),
  }),
})
  .middleware(Permissions)
  .annotate(RateLimit, {
    by: 'user',
    key: 'ai-filters',
    limit: 100,
    window: '1 hour',
  })
