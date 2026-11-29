import { type } from 'arktype'
import { Effect } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const remove = orpc
  .use(authMiddleware)
  .input(type({ provider: aiKeyProvider }))
  .effect(function* removeHandler({ context, input }) {
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.remove(context.user.id, input.provider)
    )
  })
