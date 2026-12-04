import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import { AiRpcs } from '../rpcs'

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
