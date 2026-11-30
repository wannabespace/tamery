import { TAMERY_ACCOUNT } from '@tamery/ai/models'
import { Effect, Schema } from 'effect'

import { AiProviders } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      enabled: Schema.Boolean,
      id: Schema.Union([
        Schema.String.check(Schema.isUUID(7)),
        Schema.Literal(TAMERY_ACCOUNT),
      ]),
    })
  )
  .effect(function* setEnabledHandler({ context, input }) {
    yield* Effect.andThen(AiProviders, (aiProviders) =>
      aiProviders.setEnabled(context.user.id, input.id, input.enabled)
    )
  })
