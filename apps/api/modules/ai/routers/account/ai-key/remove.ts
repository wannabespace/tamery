import { Effect, Schema } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const remove = orpc
  .use(authMiddleware)
  .input(Schema.Struct({ provider: aiKeyProvider }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.remove(context.user.id, input.provider)
    )
  })
