import { logProviderError } from '@tamery/ai/provider-error'
import { openRouterLimit } from '@tamery/ai/server/models'
import { AiRpcs } from '@tamery/api-contract/ai'
import { AiAccess } from '@tamery/api-contract/context'
import { AiKeyRefused, AiProviderUnreachable } from '@tamery/shared/errors/ai'
import { NotFound } from '@tamery/shared/errors/http'
import { Effect } from 'effect'

import { requirePermission } from '~/rpc/permissions'

export const getOpenRouterLimitHandler = AiRpcs.toLayerHandler(
  'GetOpenRouterLimit',
  Effect.succeed(
    Effect.fn(function* getOpenRouterLimit({ id }) {
      yield* requirePermission('ai.chat.use')
      const { aiProviders } = yield* AiAccess
      const row = aiProviders?.find((provider) => provider.id === id)
      if (row?.kind !== 'openrouter' || !row.key) {
        return yield* new NotFound({
          message: 'This provider is no longer in Settings → AI.',
        })
      }
      return yield* openRouterLimit(row.key).pipe(
        Effect.catch((error) =>
          Effect.andThen(
            logProviderError('OpenRouter limit', error),
            Effect.fail(
              error._tag === 'ProviderRefused' &&
                (error.status === 401 || error.status === 403)
                ? new AiKeyRefused()
                : new AiProviderUnreachable()
            )
          )
        )
      )
    })
  )
)
