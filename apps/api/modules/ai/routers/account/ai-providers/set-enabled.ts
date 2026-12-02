import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import type { AiProvidersSetEnabledPayload } from '../../../rpcs'

export const setEnabled = Effect.fn('account.aiProviders.setEnabled')(
  function* setEnabled(input: typeof AiProvidersSetEnabledPayload.Type) {
    const { user } = yield* CurrentSession
    const aiProviders = yield* AiProviders
    yield* aiProviders.setEnabled(user.id, input.id, input.enabled)
  }
)
