import { verifyAiKey } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { type } from 'arktype'
import { Effect } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const set = orpc
  .use(authMiddleware)
  .input(
    type({
      key: type('string.trim').to('0 < string <= 500'),
      provider: aiKeyProvider,
    })
  )
  .errors({
    BAD_REQUEST: {
      message: 'The provider refused this key. Check it and try again.',
    },
  })
  .effect(function* setHandler({ context, errors, input }) {
    yield* Effect.tryPromise(() => verifyAiKey(input)).pipe(
      Effect.catch(({ cause }) => {
        logProviderError('ai key verification', cause)
        return Effect.fail(errors.BAD_REQUEST())
      })
    )
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.set(context.user.id, input)
    )
  })
