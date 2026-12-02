import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { Shares } from '../../shares'

export const list = Effect.fn('shares.list')(function* list() {
  const { user } = yield* CurrentSession
  const shares = yield* Shares
  return yield* shares.list(user.id)
})
