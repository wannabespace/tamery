import type { ShareSaveInput } from '@tamery/shared/share'
import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Shares } from '../../shares'

export const save = Effect.fn('shares.save')(function* save(
  input: ShareSaveInput
) {
  const { user } = yield* CurrentSession
  const shares = yield* Shares
  return yield* shares.save(user.id, input)
})
