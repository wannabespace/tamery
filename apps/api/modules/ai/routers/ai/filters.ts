import { generateFilters } from '@tamery/ai/features'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { AiFeature } from '@tamery/ai/usage'
import { AiBudgetSpent } from '@tamery/shared/errors/billing'
import { Effect, Schema } from 'effect'

import { AiUsage, Usage } from '~/modules/billing'
import { orpc, permissionsMiddleware, rateLimitMiddleware } from '~/orpc'

import { providerFailed } from '../../provider-failed'

export const filters = orpc
  .use(permissionsMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 100,
      prefix: 'ai-filters:',
      window: '1 hour',
    })
  )
  .errors({
    [AiBudgetSpent.code]: AiBudgetSpent,
    INTERNAL_SERVER_ERROR: { message: 'AI filters failed. Try again.' },
  })
  .input(
    Schema.Struct({
      context: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.context)),
      prompt: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.prompt)),
    })
  )
  .effect(function* filtersHandler({ context, errors, input, signal }) {
    const aiUsage = yield* AiUsage
    const usage = yield* Usage
    return yield* usage
      .metered(context, 'filters', (skipCount) =>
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
      .pipe(providerFailed('filters', errors.INTERNAL_SERVER_ERROR))
  })
