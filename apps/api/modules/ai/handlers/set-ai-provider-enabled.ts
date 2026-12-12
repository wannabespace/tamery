import { AiRpcs } from '@tamery/api-contract/ai'
import { CurrentSession } from '@tamery/api-contract/context'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { Db } from '~/platform/db'

export const setAiProviderEnabledHandler = AiRpcs.toLayerHandler(
  'SetAiProviderEnabled',
  Effect.gen(function* makeSetAiProviderEnabled() {
    const aiProviders = yield* AiProviders
    return ({ enabled, id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(aiProviders.setEnabled(user.id, id, enabled))
      ).pipe(Db.orDie)
  })
)
