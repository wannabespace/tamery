import { MAX_AI_PROVIDERS } from '@tamery/shared/ai-provider'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

export const reorder = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      ids: Schema.Array(Schema.String.check(Schema.isUUID(7))).check(
        Schema.isMaxLength(MAX_AI_PROVIDERS)
      ),
    })
  )
  .errors({
    CONFLICT: {
      message:
        'Your providers changed, or an agent is below another provider. Reload and try again.',
    },
  })
  .effect(function* reorderHandler({ context, errors, input }) {
    const reordered = yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.reorder(context.user.id, input.ids)
    )
    if (!reordered) {
      return yield* Effect.fail(errors.CONFLICT())
    }
  })
