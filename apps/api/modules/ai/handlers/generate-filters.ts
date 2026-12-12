import { generateFilters } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRpcs } from '@tamery/api-contract/ai'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiUsage, Usage } from '~/modules/billing'
import { withAbortSignal } from '~/platform/abort-signal'
import { Db } from '~/platform/db'

import { providerFailed } from '../provider-failed'

export const generateFiltersHandler = AiRpcs.toLayerHandler(
  'GenerateFilters',
  Effect.gen(function* makeGenerateFilters() {
    const aiUsage = yield* AiUsage
    const usage = yield* Usage
    return (input) =>
      Effect.gen(function* filters() {
        const { user } = yield* CurrentSession
        const { subscription } = yield* AiAccess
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
      }).pipe(Db.orDie)
  })
)
