import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { AiProvidersFull } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'

import { verifyAiProvider } from '../verify-ai-provider'

export const addAiProviderHandler = AiRpcs.toLayerHandler(
  'AddAiProvider',
  Effect.gen(function* makeAddAiProvider() {
    const aiProviders = yield* AiProviders
    return (input) =>
      Effect.gen(function* add() {
        const { user } = yield* CurrentSession
        if (input.kind !== 'agent') {
          yield* verifyAiProvider(
            input.kind === 'endpoint'
              ? { ...input, provider: input.kind }
              : { key: input.key, provider: input.kind }
          )
        }
        const added = yield* aiProviders.add(user.id, {
          agentId: null,
          baseUrl: null,
          family: null,
          key: null,
          model: null,
          ...input,
        })
        if (!added) {
          return yield* new AiProvidersFull()
        }
      }).pipe(Db.orDie)
  })
)
