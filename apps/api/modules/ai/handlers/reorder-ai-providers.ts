import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { AiProvidersChanged } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'

export const reorderAiProvidersHandler = AiRpcs.toLayerHandler(
  'ReorderAiProviders',
  Effect.gen(function* makeReorderAiProviders() {
    const aiProviders = yield* AiProviders
    return ({ ids }) =>
      Effect.gen(function* reorder() {
        const { user } = yield* CurrentSession
        if (!(yield* aiProviders.reorder(user.id, ids))) {
          return yield* new AiProvidersChanged()
        }
      })
  })
)
