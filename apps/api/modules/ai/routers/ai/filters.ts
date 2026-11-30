import { ratelimit } from '@orpc/ratelimit'
import { RedisRateLimiter } from '@orpc/ratelimit/redis'
import { generateFilters } from '@tamery/ai/features'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { AiFeature } from '@tamery/ai/usage'
import { AiBudgetSpent } from '@tamery/shared/errors/billing'
import { Effect, Schema } from 'effect'

import { redis } from '~/lib/redis'
import { AiUsage, Usage } from '~/modules/billing'
import { orpc, permissionsMiddleware } from '~/orpc'

const limiter = new RedisRateLimiter(redis, {
  maxRequests: 100,
  prefix: 'ai-filters:',
  window: 60 * 60 * 1000,
})

export const filters = orpc
  .use(permissionsMiddleware)
  .use(ratelimit({ key: ({ context }) => context.user.id, limiter }))
  .errors({ [AiBudgetSpent.code]: AiBudgetSpent })
  .input(
    Schema.Struct({
      context: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.context)),
      prompt: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.prompt)),
    })
  )
  .effect(function* filtersHandler({ input, signal, context }) {
    const aiUsage = yield* AiUsage
    const usage = yield* Usage
    return yield* usage.metered(context, 'filters', (skipCount) =>
      generateFilters({
        context: input.context,
        prompt: input.prompt,
        signal,
        telemetry: aiUsage.telemetry({
          feature: AiFeature.Filters,
          ownKey: false,
          userId: context.user.id,
        }),
      }).pipe(
        Effect.orDie,
        Effect.map((result) => {
          if (
            result.filters.length === 0 &&
            Object.keys(result.orderBy).length === 0
          ) {
            skipCount()
          }
          return result
        })
      )
    )
  })
