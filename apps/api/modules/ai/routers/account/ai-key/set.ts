import { verifyAiKey } from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { Effect, Schema } from 'effect'

import { AiKeys } from '~/modules/billing'
import { authMiddleware, orpc } from '~/orpc'

import { aiKeyProvider } from './provider'

export const set = orpc
  .use(authMiddleware)
  .input(
    Schema.Struct({
      key: Schema.Trim.check(Schema.isNonEmpty(), Schema.isMaxLength(500)),
      provider: aiKeyProvider,
    })
  )
  .errors({
    BAD_REQUEST: {
      message: 'The provider refused this key. Check it and try again.',
    },
  })
  .effect(function* setHandler({ context, errors, input }) {
    yield* verifyAiKey(input).pipe(
      Effect.catch((error) =>
        Effect.andThen(
          logProviderError('ai key verification', error),
          Effect.fail(errors.BAD_REQUEST())
        )
      )
    )
    yield* Effect.andThen(AiKeys, (aiKeys) =>
      aiKeys.set(context.user.id, input)
    )
  })
