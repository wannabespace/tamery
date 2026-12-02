import { generateFilters } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { AiUsage, Usage } from '~/modules/billing'
import { AiAccess, CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { providerFailed } from '../../provider-failed'
import type { FiltersPayload } from '../../rpcs'

export const filters = Effect.fn('ai.filters')(function* filters(
  input: typeof FiltersPayload.Type
) {
  const { user } = yield* CurrentSession
  yield* rateLimit({
    key: `ai-filters:${user.id}`,
    limit: 100,
    window: '1 hour',
  })
  const { subscription } = yield* AiAccess
  const aiUsage = yield* AiUsage
  const usage = yield* Usage
  return yield* withAbortSignal((signal) =>
    usage.metered({ subscription, user }, 'filters', (skipCount) =>
      generateFilters({
        context: input.context,
        prompt: input.prompt,
        signal,
        telemetry: aiUsage.telemetry({
          feature: AiFeature.Filters,
          ownKey: false,
          userId: user.id,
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
  ).pipe(providerFailed('filters', () => AiRequestFailed.of('filters')))
})
