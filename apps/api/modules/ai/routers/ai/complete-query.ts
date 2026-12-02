import { completeQuery as runCompleteQuery } from '@tamery/ai/features'
import { AI_QUERY_LIMITS } from '@tamery/ai/limits'
import { AiFeature } from '@tamery/ai/usage'
import { ConnectionType } from '@tamery/shared/enums/connection-type'
import { AiBudgetSpent } from '@tamery/shared/errors/billing'
import { Effect, Schema } from 'effect'

import { AiUsage, Usage } from '~/modules/billing'
import { orpc, permissionsMiddleware, rateLimitMiddleware } from '~/orpc'
import { BackgroundWork } from '~/platform/background'

import { providerFailed } from '../../provider-failed'

export const completeQuery = orpc
  .use(permissionsMiddleware)
  .use(
    rateLimitMiddleware({
      key: (context) => context.user.id,
      limit: 1200,
      prefix: 'ai-complete-query:',
      window: '1 hour',
    })
  )
  .errors({
    [AiBudgetSpent.code]: AiBudgetSpent,
    INTERNAL_SERVER_ERROR: { message: 'The completion failed. Try again.' },
  })
  .input(
    Schema.Struct({
      context: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.context)),
      prefix: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      suffix: Schema.String.check(Schema.isMaxLength(AI_QUERY_LIMITS.query)),
      type: Schema.Enum(ConnectionType),
    })
  )
  .effect(function* completeQueryHandler({ context, errors, input, signal }) {
    const scope = {
      feature: AiFeature.CompleteQuery,
      ownKey: false,
      userId: context.user.id,
    }
    const aiUsage = yield* AiUsage
    const background = yield* BackgroundWork
    const usage = yield* Usage
    return yield* usage
      .metered(context, 'complete', () =>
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
      .pipe(providerFailed('query completion', errors.INTERNAL_SERVER_ERROR))
  })
