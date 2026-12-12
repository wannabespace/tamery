import { completeQuery } from '@tamery/ai/server/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRpcs } from '@tamery/api-contract/ai'
import { AiAccess, CurrentSession } from '@tamery/api-contract/context'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiUsage, Usage } from '~/modules/billing'
import { withAbortSignal } from '~/platform/abort-signal'
import { BackgroundWork } from '~/platform/background'
import { Db } from '~/platform/db'

import { providerFailed } from '../provider-failed'

export const completeQueryHandler = AiRpcs.toLayerHandler(
  'CompleteQuery',
  Effect.gen(function* makeCompleteQuery() {
    const aiUsage = yield* AiUsage
    const background = yield* BackgroundWork
    const usage = yield* Usage
    return (input) =>
      Effect.gen(function* complete() {
        const { user } = yield* CurrentSession
        const { subscription } = yield* AiAccess
        const scope = {
          feature: AiFeature.CompleteQuery,
          ownKey: false,
          userId: user.id,
        }
        return yield* withAbortSignal((signal) =>
          usage.metered({ subscription, user }, 'complete', () =>
            completeQuery({
              connectionType: input.type,
              context: input.context,
              onUsage: (modelId, modelUsage, providerCost, at) =>
                background.fork(
                  aiUsage.record(scope, modelId, modelUsage, providerCost, at)
                ),
              prefix: input.prefix,
              signal,
              suffix: input.suffix,
            }).pipe(Effect.orDie)
          )
        ).pipe(
          providerFailed('query completion', () =>
            AiRequestFailed.of('complete')
          )
        )
      }).pipe(Db.orDie)
  })
)
