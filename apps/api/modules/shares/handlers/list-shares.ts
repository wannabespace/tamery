import { CurrentSession } from '@tamery/api-contract/context'
import { SharesRpcs } from '@tamery/api-contract/shares'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Shares } from '../shares'

export const listSharesHandler = SharesRpcs.toLayerHandler(
  'ListShares',
  Effect.gen(function* makeListShares() {
    const shares = yield* Shares
    return () =>
      Effect.andThen(CurrentSession, ({ user }) => shares.list(user.id)).pipe(
        Db.orDie
      )
  })
)
