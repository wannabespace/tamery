import { Effect, Schema } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ enabled: Schema.Boolean, provider: aiKeyProvider }))
  .effect(function* setEnabledHandler({ context, input }) {
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.setEnabled(context.user.id, input.provider, input.enabled)
    )
  })
