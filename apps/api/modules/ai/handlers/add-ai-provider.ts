import {
  isPublicEndpoint,
  PRIVATE_ENDPOINT_MESSAGE,
  verifyAiKey,
} from '@tamery/ai/models'
import { logProviderError } from '@tamery/ai/provider-error'
import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import {
  AiEndpointRejected,
  AiKeyRefused,
  AiProvidersFull,
  AiProviderUnreachable,
  PrivateAiEndpoint,
} from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'

export const addAiProviderHandler = AiRpcs.toLayerHandler(
  'AddAiProvider',
  Effect.gen(function* makeAddAiProvider() {
    const aiProviders = yield* AiProviders
    return (input) =>
      Effect.gen(function* add() {
        const { user } = yield* CurrentSession
        if (
          input.kind === 'endpoint' &&
          !(yield* isPublicEndpoint(input.baseUrl))
        ) {
          return yield* new PrivateAiEndpoint({
            message: PRIVATE_ENDPOINT_MESSAGE,
          })
        }
        if (input.kind !== 'agent') {
          yield* verifyAiKey(
            input.kind === 'endpoint'
              ? { ...input, provider: input.kind }
              : { key: input.key, provider: input.kind }
          ).pipe(
            Effect.catch((error) => {
              const status =
                error._tag === 'ProviderRefused' ? error.status : null
              let failure:
                | AiEndpointRejected
                | AiKeyRefused
                | AiProviderUnreachable = new AiProviderUnreachable()
              if (status === 401 || status === 403) {
                failure = new AiKeyRefused()
              } else if (status && input.kind === 'endpoint') {
                failure = new AiEndpointRejected()
              }
              return Effect.andThen(
                logProviderError('ai provider verification', error),
                Effect.fail(failure)
              )
            })
          )
        }
        const added = yield* aiProviders.add(user.id, {
          agentId: null,
          baseUrl: null,
          family: null,
          key: null,
          model: null,
          name: null,
          ...input,
        })
        if (!added) {
          return yield* new AiProvidersFull()
        }
      })
  })
)
