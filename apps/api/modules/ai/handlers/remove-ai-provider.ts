import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'

export const removeAiProviderHandler = AiRpcs.toLayerHandler(
  'RemoveAiProvider',
  Effect.gen(function* makeRemoveAiProvider() {
    const aiProviders = yield* AiProviders
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(aiProviders.remove(user.id, id))
      )
  })
)
