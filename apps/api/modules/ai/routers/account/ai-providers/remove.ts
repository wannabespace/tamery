import { Effect } from 'effect'

import { AiProviders } from '~/modules/billing'
import { CurrentSession } from '~/rpc/context'

import type { AiProvidersIdPayload } from '../../../rpcs'

export const remove = Effect.fn('account.aiProviders.remove')(function* remove(
  input: typeof AiProvidersIdPayload.Type
) {
  const { user } = yield* CurrentSession
  const aiProviders = yield* AiProviders
  yield* aiProviders.remove(user.id, input.id)
})
