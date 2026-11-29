import { type } from 'arktype'
import { Effect } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const setEnabled = orpc
  .use(authMiddleware)
  .input(type({ enabled: 'boolean', provider: aiKeyProvider }))
  .effect(function* setEnabledHandler({ context, input }) {
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.setEnabled(context.user.id, input.provider, input.enabled)
    )
  })
