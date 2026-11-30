import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

const MAX_PROVIDERS = 100

export const reorder = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      ids: Schema.Array(Schema.String.check(Schema.isUUID(7))).check(
        Schema.isMaxLength(MAX_PROVIDERS)
      ),
    })
  )
  .effect(function* reorderHandler({ context, input }) {
    yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.reorder(context.user.id, input.ids)
    )
  })
