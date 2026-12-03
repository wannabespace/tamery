import { Effect } from 'effect'

import { CurrentSession } from '~/rpc/context'

import { SharesRpcs } from '../rpcs'
import { Shares } from '../shares'

export const listSharesHandler = SharesRpcs.toLayerHandler(
  'ListShares',
  Effect.gen(function* makeListShares() {
    const shares = yield* Shares
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => shares.list(user.id))
  })
)
