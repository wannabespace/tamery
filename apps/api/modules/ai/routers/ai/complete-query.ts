import { completeQuery as runCompleteQuery } from '@tamery/ai/features'
import { AiFeature } from '@tamery/ai/usage'
import { AiRequestFailed } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { withAbortSignal } from '~/lib/abort-signal'
import { AiUsage, Usage } from '~/modules/billing'
import { BackgroundWork } from '~/platform/background'
import { AiAccess, CurrentSession } from '~/rpc/context'
import { rateLimit } from '~/rpc/rate-limit'

import { providerFailed } from '../../provider-failed'
import type { CompleteQueryPayload } from '../../rpcs'

export const completeQuery = Effect.fn('ai.completeQuery')(
  function* completeQuery(input: typeof CompleteQueryPayload.Type) {
    const { user } = yield* CurrentSession
    yield* rateLimit({
      key: `ai-complete-query:${user.id}`,
      limit: 1200,
      window: '1 hour',
    })
    const { subscription } = yield* AiAccess
    const scope = {
      feature: AiFeature.CompleteQuery,
      ownKey: false,
      userId: user.id,
    }
    const aiUsage = yield* AiUsage
    const background = yield* BackgroundWork
    const usage = yield* Usage
    return yield* withAbortSignal((signal) =>
      usage.metered({ subscription, user }, 'complete', () =>
        runCompleteQuery({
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
      providerFailed('query completion', () => AiRequestFailed.of('complete'))
    )
  }
)
