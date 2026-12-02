import { AiProvidersChanged } from '@tamery/shared/errors/ai'
import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import type { AiProvidersReorderPayload } from '../../../rpcs'

export const reorder = Effect.fn('account.aiProviders.reorder')(
  function* reorder(input: typeof AiProvidersReorderPayload.Type) {
    const { user } = yield* CurrentSession
    const aiProviders = yield* AiProviders
    if (!(yield* aiProviders.reorder(user.id, input.ids))) {
      return yield* new AiProvidersChanged()
    }
  }
)
