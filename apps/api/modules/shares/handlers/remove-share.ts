import { CurrentSession } from '@tamery/api-contract/context'
import { SharesRpcs } from '@tamery/api-contract/shares'
import { Effect } from 'effect'

import { Shares } from '../shares'

export const removeShareHandler = SharesRpcs.toLayerHandler(
  'RemoveShare',
  Effect.gen(function* makeRemoveShare() {
    const shares = yield* Shares
    return ({ id }) =>
      Effect.andThen(CurrentSession, ({ user }) =>
        Effect.asVoid(shares.remove(user.id, id))
      )
  })
)
