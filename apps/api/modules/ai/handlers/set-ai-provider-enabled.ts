import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import { AiRpcs } from '../rpcs'

export const setAiProviderEnabledHandler = AiRpcs.toLayerHandler(
  'SetAiProviderEnabled',
  Effect.gen(function* makeSetAiProviderEnabled() {
    const aiProviders = yield* AiProviders
    return ({ enabled, id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(aiProviders.setEnabled(user.id, id, enabled))
      )
  })
)
