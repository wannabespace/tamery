import { logProviderError } from '@tamery/ai/provider-error'
import type { AiKey } from '@tamery/ai/server/models'
import {
  isPublicEndpoint,
  PRIVATE_ENDPOINT_MESSAGE,
  verifyAiKey,
} from '@tamery/ai/server/models'
import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProviderUnreachable,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

export const verifyAiProvider = Effect.fn(function* verifyAiProvider(
  key: AiKey
) {
  if (key.provider === 'endpoint' && !(yield* isPublicEndpoint(key.baseUrl))) {
    return yield* new PrivateAiEndpoint({ message: PRIVATE_ENDPOINT_MESSAGE })
  }
  yield* verifyAiKey(key).pipe(
    Effect.catch((error) => {
      const status = error._tag === 'ProviderRefused' ? error.status : null
      let failure: AiEndpointRejected | AiKeyRefused | AiProviderUnreachable =
        new AiProviderUnreachable()
      if (status === 401 || status === 403) {
        failure = new AiKeyRefused()
      } else if (status && key.provider === 'endpoint') {
        failure = new AiEndpointRejected()
      }
      return Effect.andThen(
        logProviderError('ai provider verification', error),
        Effect.fail(failure)
      )
    })
  )
})
