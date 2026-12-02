import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import type { SharesRemovePayload } from '../../rpcs'
import { Shares } from '../../shares'

export const remove = Effect.fn('shares.remove')(function* remove(
  input: typeof SharesRemovePayload.Type
) {
  const { user } = yield* CurrentSession
  const shares = yield* Shares
  yield* shares.remove(user.id, input.id)
})
