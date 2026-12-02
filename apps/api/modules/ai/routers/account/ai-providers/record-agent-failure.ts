import { AI_PROVIDER_STATUSES } from '@tamery/shared/ai-provider'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

export const recordAgentFailure = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      id: Schema.String.check(Schema.isUUID(7)),
      startedAt: Schema.Finite,
      status: Schema.Literals(AI_PROVIDER_STATUSES),
    })
  )
  .effect(function* recordAgentFailureHandler({ context, input }) {
    yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.recordStatus(
        context.user.id,
        input.id,
        input.status,
        new Date(Math.min(input.startedAt, Date.now()))
      )
    )
  })
