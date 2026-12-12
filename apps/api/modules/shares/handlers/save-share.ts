import { CurrentSession } from '@tamery/api-contract/context'
import { SharesRpcs } from '@tamery/api-contract/shares'
import { Effect } from 'effect'

import { Db } from '~/platform/db'

import { Shares } from '../shares'

export const saveShareHandler = SharesRpcs.toLayerHandler(
  'SaveShare',
  Effect.gen(function* makeSaveShare() {
    const shares = yield* Shares
    return (input) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        shares.save(user.id, input)
      ).pipe(Db.orDie)
  })
)
